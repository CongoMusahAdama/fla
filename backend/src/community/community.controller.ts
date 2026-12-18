import { Body, Controller, Delete, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CommunityService } from './community.service';
import { CreateCommunityCommentDto, CreateCommunityPostDto, LikeCommunityPostDto } from './community.dto';

type Req = { user?: { userId?: string; role?: string } };

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @SkipThrottle()
  @Get('posts')
  @UseGuards(OptionalJwtAuthGuard)
  list(@Query() query: Record<string, string>, @Request() req: Req) {
    return this.community.listPosts(query, req.user);
  }

  /** Admin HQ list of every post. */
  @Get('admin/posts')
  @UseGuards(AuthGuard('jwt'))
  adminList(@Query() query: Record<string, string>, @Request() req: Req) {
    return this.community.adminListPosts(query, req.user);
  }

  @Post('posts')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateCommunityPostDto, @Request() req: Req) {
    return this.community.createPost(dto, req.user);
  }

  @Delete('posts/:id')
  @UseGuards(AuthGuard('jwt'))
  remove(@Param('id') id: string, @Request() req: Req) {
    return this.community.deletePost(id, req.user);
  }

  @Post('posts/:id/like')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  like(@Param('id') id: string, @Body() dto: LikeCommunityPostDto, @Request() req: Req) {
    return this.community.toggleLike(id, req.user, dto.deviceId);
  }

  @SkipThrottle()
  @Get('posts/:id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  comments(@Param('id') id: string, @Query('deviceId') deviceId: string, @Request() req: Req) {
    return this.community.listComments(id, req.user, deviceId);
  }

  @Post('comments/:id/like')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  likeComment(@Param('id') id: string, @Body() dto: LikeCommunityPostDto, @Request() req: Req) {
    return this.community.toggleCommentLike(id, req.user, dto.deviceId);
  }

  @Post('posts/:id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  comment(@Param('id') id: string, @Body() dto: CreateCommunityCommentDto, @Request() req: Req) {
    return this.community.addComment(id, dto, req.user);
  }

  /** One post, for the page a notification opens. */
  @SkipThrottle()
  @Get('posts/:id')
  @UseGuards(OptionalJwtAuthGuard)
  one(@Param('id') id: string, @Query('deviceId') deviceId: string, @Request() req: Req) {
    return this.community.getPost(id, req.user, deviceId);
  }

  /** Which of these shops (comma-separated ids) the viewer follows. */
  @SkipThrottle()
  @Get('vendors/following')
  @UseGuards(OptionalJwtAuthGuard)
  followingStatus(@Query('vendorIds') vendorIds: string, @Query('deviceId') deviceId: string, @Request() req: Req) {
    return this.community.followingStatus(String(vendorIds || '').split(','), req.user, deviceId);
  }

  /** Follow or unfollow a vendor. Guests are remembered by their browser id. */
  @Post('vendors/:vendorId/follow')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  follow(@Param('vendorId') vendorId: string, @Body() dto: LikeCommunityPostDto, @Request() req: Req) {
    return this.community.toggleFollow(vendorId, req.user, dto.deviceId);
  }

  /** Vendor dashboard numbers: followers, posts, likes, comments. */
  @Get('me/stats')
  @UseGuards(AuthGuard('jwt'))
  stats(@Request() req: Req) {
    return this.community.myStats(req.user);
  }

  /** Admin, the post's vendor, or the author (account, or the guest's own phone). */
  @Delete('comments/:id')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  removeComment(@Param('id') id: string, @Query('deviceId') deviceId: string, @Request() req: Req) {
    return this.community.deleteComment(id, req.user, deviceId);
  }
}
