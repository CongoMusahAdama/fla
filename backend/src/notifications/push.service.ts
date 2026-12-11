import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as webpush from 'web-push';
import { PushSubscription, PushSubscriptionDocument } from './schemas/push-subscription.schema';
import { Recipient, recipientFilter } from './recipient';

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  /** Unread count: the number on the app icon. */
  badge?: number;
  /** Big picture under the text (Android). */
  image?: string;
  /** Small round picture beside the text, e.g. the vendor's photo. */
  icon?: string;
};
type SubKeys = { endpoint: string; keys: { p256dh: string; auth: string } };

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

  /** Saves this phone for the recipient. A phone that signs in moves from its guest id to the account. */
  async subscribe(r: Recipient, sub: SubKeys) {
    const owner = recipientFilter(r);
    await this.subModel
      .updateOne(
        { endpoint: sub.endpoint },
        {
          $set: { ...owner, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          $unset: 'userId' in r ? { deviceId: 1 } : { userId: 1 },
        },
        { upsert: true },
      )
      .exec();
    return { subscribed: true };
  }

  async unsubscribe(r: Recipient, endpoint: string) {
    await this.subModel.deleteOne({ ...recipientFilter(r), endpoint }).exec();
    return { subscribed: false };
  }

  /** Waits for delivery so a serverless function does not stop before the push is sent. */
  async sendTo(r: Recipient, payload: PushPayload) {
    if (!this.enabled) return;
    const subs = await this.subModel.find(recipientFilter(r)).lean().exec();
    if (!subs.length) return;
    const body = JSON.stringify(payload);
    await Promise.all(
      subs.map(async (s: any) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
            TTL: 60 * 60 * 24,
            // Deliver straight away, even when the phone is asleep (Android otherwise batches them).
            urgency: 'high',
            timeout: 8000,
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

  /** Kept for existing callers. */
  sendToUser(userId: string, payload: PushPayload) {
    return this.sendTo({ userId }, payload);
  }
}
