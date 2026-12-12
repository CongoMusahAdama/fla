import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { PushService } from './push.service';
import { Recipient, recipientFilter } from './recipient';

/** image/icon only go to the phone notification; they aren't stored. */
type NotificationData = {
    title: string;
    message: string;
    type?: string;
    link?: string;
    image?: string;
    icon?: string;
    /** false = only shows in the app's bell, never pings the phone (e.g. likes). */
    push?: boolean;
};

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

    constructor(
        @InjectModel(Notification.name) private notificationModel: Model<NotificationDocument>,
        private readonly push: PushService,
    ) { }

    /** Saves the notification for an account. Kept for existing callers. */
    async create(userId: string, data: any): Promise<Notification> {
        return this.notify({ userId }, data);
    }

    /**
     * Saves a notification for an account or a guest phone, then sends it to
     * their phone if they turned notifications on. Waits for the push (a
     * serverless function can stop as soon as the request ends), but a push
     * failure never breaks the action that caused it.
     */
    async notify(r: Recipient, data: NotificationData): Promise<Notification> {
        const { image, icon, push, ...stored } = data;
        const saved = await this.notificationModel.create({ ...recipientFilter(r), ...stored });
        if (push === false) return saved;
        try {
            const badge = await this.unreadCountFor(r);
            await this.push.sendTo(r, {
                title: String(data?.title || 'Flamingo'),
                body: String(data?.message || ''),
                url: data?.link || '/',
                badge,
                ...(image ? { image } : {}),
                ...(icon ? { icon } : {}),
            });
        } catch (err: any) {
            this.logger.warn(`Push skipped: ${err?.message || err}`);
        }
        return saved;
    }

    /** Same notification to many people (e.g. a vendor's followers), in small batches. */
    async notifyMany(recipients: Recipient[], data: NotificationData) {
        const BATCH = 25;
        for (let i = 0; i < recipients.length; i += BATCH) {
            await Promise.all(
                recipients.slice(i, i + BATCH).map((r) =>
                    this.notify(r, data).catch((err) => this.logger.warn(`Notify failed: ${err?.message || err}`)),
                ),
            );
        }
    }

    async findByUser(userId: string): Promise<Notification[]> {
        return this.listFor({ userId });
    }

    async listFor(r: Recipient): Promise<Notification[]> {
        return this.notificationModel.find(recipientFilter(r)).sort({ createdAt: -1 }).limit(50).exec();
    }

    async unreadCount(userId: string): Promise<number> {
        return this.unreadCountFor({ userId });
    }

    async unreadCountFor(r: Recipient): Promise<number> {
        return this.notificationModel.countDocuments({ ...recipientFilter(r), isRead: false }).exec();
    }

    /** Only the owner can mark their own notification as read. */
    async markAsRead(id: string, userId?: string): Promise<Notification | null> {
        if (!Types.ObjectId.isValid(id)) return null;
        const filter: Record<string, unknown> = { _id: new Types.ObjectId(id) };
        if (userId) filter.userId = new Types.ObjectId(userId);
        return this.notificationModel.findOneAndUpdate(filter, { isRead: true }, { new: true }).exec();
    }

    async markAllRead(userId: string) {
        return this.markAllReadFor({ userId });
    }

    async markAllReadFor(r: Recipient) {
        await this.notificationModel.updateMany({ ...recipientFilter(r), isRead: false }, { isRead: true }).exec();
        return { unread: 0 };
    }
}
