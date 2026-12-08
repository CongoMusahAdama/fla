import { Controller, Get, Patch, Post, Delete, Param, Body, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle } from '@nestjs/throttler';
import { IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

class PushSubscribeDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    endpoint: string;

    @IsOptional()
    expirationTime?: number | null;

    @IsObject()
    keys: { p256dh: string; auth: string };
}

class PushUnsubscribeDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    endpoint: string;
}

@Controller('notifications')
export class NotificationsController {
    constructor(
        private readonly notificationsService: NotificationsService,
        private readonly push: PushService,
    ) { }

    @UseGuards(AuthGuard('jwt'))
    @Get('my-notifications')
    getMyNotifications(@Req() req) {
        return this.notificationsService.findByUser(req.user.userId);
    }

    /** The number shown on the bell and on the app icon. */
    @SkipThrottle()
    @UseGuards(AuthGuard('jwt'))
    @Get('unread-count')
    async unreadCount(@Req() req) {
        return { unread: await this.notificationsService.unreadCount(req.user.userId) };
    }

    @UseGuards(AuthGuard('jwt'))
    @Patch('read-all')
    markAllRead(@Req() req) {
        return this.notificationsService.markAllRead(req.user.userId);
    }

    @UseGuards(AuthGuard('jwt'))
    @Patch(':id/read')
    markAsRead(@Param('id') id: string, @Req() req) {
        return this.notificationsService.markAsRead(id, req.user.userId);
    }

    @SkipThrottle()
    @Get('push/public-key')
    publicKey() {
        return { key: this.push.publicKey() };
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('push/subscribe')
    subscribe(@Body() dto: PushSubscribeDto, @Req() req) {
        if (!dto.keys?.p256dh || !dto.keys?.auth) throw new BadRequestException('Invalid subscription');
        return this.push.subscribe(req.user.userId, { endpoint: dto.endpoint, keys: dto.keys });
    }

    @UseGuards(AuthGuard('jwt'))
    @Delete('push/subscribe')
    unsubscribe(@Body() dto: PushUnsubscribeDto, @Req() req) {
        return this.push.unsubscribe(req.user.userId, dto.endpoint);
    }
}
