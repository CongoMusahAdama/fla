import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as webpush from 'web-push';
import { PushSubscription, PushSubscriptionDocument } from './schemas/push-subscription.schema';

export type PushPayload = { title: string; body: string; url?: string; badge?: number };

/**
 * Sends phone notifications to the installed Flamingo app.
 * Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in the environment; without
 * them, everything else still works and pushes are simply skipped.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly enabled: boolean;

  constructor(@InjectModel(PushSubscription.name) private subModel: Model<PushSubscriptionDocument>) {
    const pub = process.env.VAPID_PUBLIC_KEY;
    const priv = process.env.VAPID_PRIVATE_KEY;
    this.enabled = !!(pub && priv);
    if (this.enabled) {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@flamingo-store1.com', pub!, priv!);
    } else {
      this.logger.warn('Push notifications are off: VAPID keys are not set.');
    }
  }

  publicKey(): string {
    return this.enabled ? String(process.env.VAPID_PUBLIC_KEY) : '';
  }

  async subscribe(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    await this.subModel
      .updateOne(
        { endpoint: sub.endpoint },
        { userId: new Types.ObjectId(userId), endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        { upsert: true },
      )
      .exec();
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.subModel.deleteOne({ userId: new Types.ObjectId(userId), endpoint }).exec();
    return { subscribed: false };
  }

  async sendToUser(userId: string, payload: PushPayload) {
    if (!this.enabled) return;
    const subs = await this.subModel.find({ userId: new Types.ObjectId(userId) }).lean().exec();
    const body = JSON.stringify(payload);
    await Promise.all(
      subs.map(async (s: any) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
            TTL: 60 * 60 * 24,
          });
        } catch (err: any) {
          // The phone uninstalled the app or turned notifications off.
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await this.subModel.deleteOne({ _id: s._id }).exec();
          } else {
            this.logger.warn(`Push failed: ${err?.statusCode || ''} ${err?.message || err}`);
          }
        }
      }),
    );
  }
}
