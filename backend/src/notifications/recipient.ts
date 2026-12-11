import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

/** Who a notification is for: an account, or a guest's phone. */
export type Recipient = { userId: string } | { deviceId: string };

const DEVICE_RX = /^[A-Za-z0-9_-]{8,80}$/;

export function isValidDeviceId(id: unknown): id is string {
  return typeof id === 'string' && DEVICE_RX.test(id);
}

/** Mongo filter for one recipient's notifications or subscriptions. */
export function recipientFilter(r: Recipient): Record<string, unknown> {
  if ('userId' in r) return { userId: new Types.ObjectId(r.userId) };
  if (!isValidDeviceId(r.deviceId)) throw new BadRequestException('Invalid device');
  return { deviceId: r.deviceId };
}
