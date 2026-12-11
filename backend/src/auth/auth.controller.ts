import { Controller, Post, Body, UseGuards, Request, Get, Patch, Res, BadRequestException, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { UpdateUserDto } from '../users/dto/update-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  AcceptTermsDto,
  ChangePasswordDto,
  SendOtpDto,
  VerifyOtpDto,
  ResendOtpDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ForgotPasswordOtpDto,
  ResetPasswordOtpDto,
} from './dto/auth-bodies.dto';
import { AuthGuard } from '@nestjs/passport';
import { UsersService } from '../users/users.service';
import { TurnstileService } from '../common/turnstile.service';
import { StreamService } from '../common/stream.service';
import { FLA_TERMS_VERSION } from '../common/constants';
import { setAuthCookie, clearAuthCookie } from './auth-cookie.util';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly turnstileService: TurnstileService,
    private readonly streamService: StreamService,
  ) { }

  @UseGuards(AuthGuard('jwt'))
  @Get('stream-token')
  async getStreamToken(@Request() req) {
    const token = await this.streamService.createToken(req.user.userId);
    return { token };
  }

  @UseGuards(AuthGuard('local'))
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('login')
  async login(@Request() req, @Res({ passthrough: true }) res: Response) {
    const loginResult = await this.authService.login(req.user);
    setAuthCookie(res, loginResult.access_token);
    return loginResult;
  }

  @Post('logout')
  async logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookie(res);
    return { message: 'Logged out' };
  }

  @Post('register')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() createUserDto: CreateUserDto, @Request() req) {
    // SECURITY: Verify human status via Cloudflare Turnstile.
    // Do not pass req.ip — behind Render/Vercel proxies a wrong remoteip makes siteverify fail.
    if (createUserDto.turnstileToken) {
      const isHuman = await this.turnstileService.verifyToken(createUserDto.turnstileToken);
      if (!isHuman) {
        throw new BadRequestException(
          'Security verification failed. Refresh the checkbox below Sign Up and try again.',
        );
      }
    } else if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException('Security verification is required. Complete the checkbox and try again.');
    }

    // SECURITY: Prevent privilege escalation. Only 'customer' and 'vendor' are allowed via public registration.
    const allowedRole = createUserDto.role === 'vendor' ? 'vendor' : 'customer';
    return this.authService.register({ ...createUserDto, role: allowedRole });
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('accept-terms')
  async acceptTerms(@Request() req, @Body() body: AcceptTermsDto) {
    const version = body?.version || FLA_TERMS_VERSION;
    const user = await this.authService.acceptTerms(req.user.userId, version);
    return { success: true, user };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async getMe(@Request() req, @Res({ passthrough: true }) res: Response) {
    const { user, access_token } = await this.authService.getSessionWithToken(req.user.userId);
    setAuthCookie(res, access_token);
    return { user, access_token };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('profile')
  getProfile(@Request() req) {
    return req.user;
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('profile')
  async updateProfile(@Request() req, @Body() updateUserDto: UpdateProfileDto) {
    const result = await this.usersService.update(req.user.userId, updateUserDto as UpdateUserDto, { isAdmin: false });
    if (!result) {
      throw new BadRequestException('Profile update failed');
    }
    return this.authService.mapPublicUser(result);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('change-password')
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  async changePassword(
    @Request() req,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(
      req.user.userId,
      body.currentPassword || '',
      body.newPassword,
    );
    // Changing the password revokes older session tokens; give this session a fresh one.
    setAuthCookie(res, result.access_token);
    return result;
  }

  @Post('send-otp')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async sendOTP(@Body() body: SendOtpDto) {
    try {
      await this.authService.sendVendorOTP(body.phone, body.name);
      return { message: 'Verification code sent via SMS', success: true };
    } catch (error) {
      console.error('Error sending OTP:', error);
      return {
        message: error.message || 'Failed to send OTP',
        success: false,
      };
    }
  }

  @Post('verify-otp')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async verifyOTP(@Body() body: VerifyOtpDto) {
    try {
      const isValid = await this.authService.verifyVendorOTP(body.phone, body.code);
      if (isValid) {
        return { message: 'OTP verified successfully', success: true };
      } else {
        return { message: 'Invalid or expired OTP', success: false };
      }
    } catch (error) {
      console.error('Error verifying OTP:', error);
      throw error;
    }
  }

  @Post('resend-otp')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async resendOTP(@Body() body: ResendOtpDto) {
    try {
      await this.authService.resendVendorOTP(body.phone);
      return { message: 'Verification code sent via SMS', success: true };
    } catch (error) {
      console.error('Error resending OTP:', error);
      return {
        message: error.message || 'Failed to resend verification SMS',
        success: false,
        mnotifyError: error.message,
        hint: 'FLA sends mNotify with sender ID from MNOTIFY_SENDER_ID (e.g. FLAMINGO). Top up SMS credits if you see HTTP 402.',
      };
    }
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('admin/create-vendor')
  async adminCreateVendor(@Body() userData: any, @Request() req) {
    // Only admins can create vendors via this endpoint
    if (req.user.role !== 'admin') {
      throw new Error('Unauthorized - Admin only');
    }
    try {
      return await this.authService.adminCreateVendor(userData);
    } catch (error) {
      console.error('Error admin creating vendor:', error);
      throw error;
    }
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    try {
      await this.authService.forgotPassword(body.email);
      return { message: 'If an account exists with that email, a reset link has been sent.', success: true };
    } catch (error) {
      console.error('Forgot password error:', error);
      return { message: error.message || 'Failed to process request', success: false };
    }
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  async resetPassword(@Body() body: ResetPasswordDto) {
    try {
      await this.authService.resetPassword(body.token, body.password);
      return { message: 'Password has been reset successfully', success: true };
    } catch (error) {
      console.error('Reset password error:', error);
      return { message: error.message || 'Failed to reset password', success: false };
    }
  }

  @Post('forgot-password-otp')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async forgotPasswordOTP(@Body() body: ForgotPasswordOtpDto) {
    try {
      await this.authService.forgotPasswordOTP(body.email);
      return { message: 'If an account exists with that email, a reset code has been sent.', success: true };
    } catch (error) {
      console.error('Forgot password OTP error:', error);
      return { message: error.message || 'Failed to process request', success: false };
    }
  }

  @Post('reset-password-otp')
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async resetPasswordWithOTP(@Body() body: ResetPasswordOtpDto) {
    try {
      await this.authService.resetPasswordWithOTP(body.email, body.code, body.password);
      return { message: 'Password has been reset successfully', success: true };
    } catch (error) {
      return { message: error.message || 'Failed to reset password', success: false };
    }
  }
}
