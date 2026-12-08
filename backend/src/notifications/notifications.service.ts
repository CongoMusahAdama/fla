import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { PushService } from './push.service';

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

    constructor(
        @InjectModel(Notification.name) private notificationModel: Model<NotificationDocument>,
        private readonly push: PushService,
    ) { }

    /** Saves the notification and, if the user turned them on, sends it to their phone. */
    async create(userId: string, data: any): Promise<Notification> {
        const notification = new this.notificationModel({
            userId: new Types.ObjectId(userId),
            ...data
        });
        const saved = await notification.save();
        // Never let a phone push failure break the action that caused it.
        this.unreadCount(userId)
            .then((badge) =>
                this.push.sendToUser(userId, {
                    title: String(data?.title || 'Flamingo'),
                    body: String(data?.message || ''),
                    url: data?.link || '/',
                    badge,
                }),
            )
            .catch((err) => this.logger.warn(`Push skipped: ${err?.message || err}`));
        return saved;
    }

    async findByUser(userId: string): Promise<Notification[]> {
        return this.notificationModel
            .find({ userId: new Types.ObjectId(userId) })
            .sort({ createdAt: -1 })
            .limit(50)
            .exec();
    }

    async unreadCount(userId: string): Promise<number> {
        return this.notificationModel.countDocuments({ userId: new Types.ObjectId(userId), isRead: false }).exec();
    }

    /** Only the owner can mark their own notification as read. */
    async markAsRead(id: string, userId?: string): Promise<Notification | null> {
        if (!Types.ObjectId.isValid(id)) return null;
        const filter: Record<string, unknown> = { _id: new Types.ObjectId(id) };
        if (userId) filter.userId = new Types.ObjectId(userId);
        return this.notificationModel.findOneAndUpdate(filter, { isRead: true }, { new: true }).exec();
    }

    async markAllRead(userId: string) {
        await this.notificationModel
            .updateMany({ userId: new Types.ObjectId(userId), isRead: false }, { isRead: true })
            .exec();
        return { unread: 0 };
    }
}
