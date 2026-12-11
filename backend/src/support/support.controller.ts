import { Controller, Post, Body, Get, UseGuards, Req, Param, Patch, ForbiddenException } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { SupportService } from './support.service';
import { AuthGuard } from '@nestjs/passport';

/** Statuses the app actually writes/reads for disputes. */
export const DISPUTE_STATUSES = ['pending', 'resolved'] as const;

export class AddDisputeMessageDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(2000)
    message: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(5)
    @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true })
    attachments?: string[];
}

export class UpdateDisputeStatusDto {
    @IsIn(DISPUTE_STATUSES as unknown as string[])
    status: string;
}

@Controller('support')
export class SupportController {
    constructor(private readonly supportService: SupportService) { }

    @UseGuards(AuthGuard('jwt'))
    @Post('dispute')
    createDispute(@Req() req, @Body() data: any) {
        return this.supportService.createDispute(req.user.userId, data);
    }

    @UseGuards(AuthGuard('jwt'))
    @Get('my-disputes')
    getMyDisputes(@Req() req) {
        if (req.user.role === 'admin') {
            return this.supportService.findAll();
        } else if (req.user.role === 'vendor') {
            return this.supportService.findByVendor(req.user.userId);
        }
        return this.supportService.findByUser(req.user.userId);
    }

    @UseGuards(AuthGuard('jwt'))
    @Get('dispute/:id')
    async getDispute(@Param('id') id: string, @Req() req) {
        const dispute = await this.supportService.findOne(id);
        if (!this.supportService.canAccess(dispute, req.user.userId, req.user.role)) {
            throw new ForbiddenException('You do not have access to this dispute');
        }
        return dispute;
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('dispute/:id/message')
    addMessage(@Param('id') id: string, @Req() req, @Body() body: AddDisputeMessageDto) {
        // Participant/admin check happens inside the service (403 otherwise).
        return this.supportService.addMessage(id, req.user.userId, req.user.role, body.message, body.attachments);
    }

    @UseGuards(AuthGuard('jwt'))
    @Patch('dispute/:id/status')
    updateStatus(@Param('id') id: string, @Req() req, @Body() body: UpdateDisputeStatusDto) {
        if (req.user.role !== 'admin') throw new ForbiddenException('Only admins can update dispute status');
        return this.supportService.updateStatus(id, body.status);
    }
}
