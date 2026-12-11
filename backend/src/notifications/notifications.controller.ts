import { Controller, Get, Patch, Post, Delete, Param, Body, Query, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';
import { isValidDeviceId } from './recipient';

class PushSubscribeDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    endpoint: string;

    @IsOptional()
    expirationTime?: number | null;

    @IsObject()
    keys: { p256dh: string; auth: string };

    /** Guests only. */
    @IsOptional()
    @IsString()
    @MaxLength(80)
    deviceId?: string;
}

class PushUnsubscribeDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    endpoint: string;
}

class GuestDeviceDto {
    @IsString()
    @MaxLength(80)
    deviceId: string;
}

function guest(deviceId: unknown) {
    if (!isValidDeviceId(deviceId)) throw new BadRequestException('Invalid device');
    return { deviceId };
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

    // ---- Guests who follow vendors without an account: identified by their phone's id. ----

    @SkipThrottle()
    @Get('guest')
    guestList(@Query('deviceId') deviceId: string) {
        return this.notificationsService.listFor(guest(deviceId));
    }

    @SkipThrottle()
    @Get('guest/unread-count')
    async guestUnread(@Query('deviceId') deviceId: string) {
        return { unread: await this.notificationsService.unreadCountFor(guest(deviceId)) };
    }

    @Patch('guest/read-all')
    guestReadAll(@Body() dto: GuestDeviceDto) {
        return this.notificationsService.markAllReadFor(guest(dto.deviceId));
    }

    @Patch(':id/read')
    @UseGuards(AuthGuard('jwt'))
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
        return this.push.subscribe({ userId: req.user.userId }, { endpoint: dto.endpoint, keys: dto.keys });
    }

    @Post('push/subscribe-guest')
    @Throttle({ default: { limit: 20, ttl: 60000 } })
    subscribeGuest(@Body() dto: PushSubscribeDto) {
        if (!dto.keys?.p256dh || !dto.keys?.auth) throw new BadRequestException('Invalid subscription');
        return this.push.subscribe(guest(dto.deviceId), { endpoint: dto.endpoint, keys: dto.keys });
    }

    @UseGuards(AuthGuard('jwt'))
    @Delete('push/subscribe')
    unsubscribe(@Body() dto: PushUnsubscribeDto, @Req() req) {
        return this.push.unsubscribe({ userId: req.user.userId }, dto.endpoint);
    }
}
