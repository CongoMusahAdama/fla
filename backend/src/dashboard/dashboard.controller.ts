import { Controller, Get, Post, Body, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNumber, IsPositive, Max } from 'class-validator';
import { DashboardService } from './dashboard.service';
import { AuthGuard } from '@nestjs/passport';

export class VendorWithdrawDto {
    @Type(() => Number)
    @IsNumber({ allowNaN: false, allowInfinity: false })
    @IsPositive()
    @Max(1_000_000)
    amount: number;
}

function requireRole(req: any, roles: string[], message: string) {
    if (!roles.includes(req.user?.role)) {
        throw new ForbiddenException(message);
    }
}

@Controller('dashboard')
@UseGuards(AuthGuard('jwt'))
export class DashboardController {
    constructor(private readonly dashboardService: DashboardService) { }

    @Get('customer/stats')
    getCustomerStats(@Request() req) {
        return this.dashboardService.getCustomerStats(req.user.userId);
    }

    @Get('vendor/stats')
    getVendorStats(@Request() req) {
        requireRole(req, ['vendor'], 'Only vendors can view vendor stats');
        return this.dashboardService.getVendorStats(req.user.userId);
    }

    @Post('vendor/withdraw')
    async withdraw(@Request() req, @Body() body: VendorWithdrawDto) {
        requireRole(req, ['vendor'], 'Only vendors can request withdrawals');
        return this.dashboardService.requestWithdrawal(req.user.userId, body.amount);
    }

    @Get('admin/stats')
    getAdminStats(@Request() req) {
        requireRole(req, ['admin'], 'Admin only');
        return this.dashboardService.getAdminStats();
    }
}
