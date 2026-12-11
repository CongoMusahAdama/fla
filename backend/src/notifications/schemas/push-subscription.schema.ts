import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

/** One phone or browser that agreed to receive push notifications. Tied to an account or, for guests, a device id. */
@Schema({ timestamps: true })
export class PushSubscription {
  @Prop({ type: Types.ObjectId, ref: 'User', index: true })
  userId?: Types.ObjectId;

  @Prop({ index: true })
  deviceId?: string;

  @Prop({ required: true, unique: true })
  endpoint: string;

  @Prop({ required: true })
  p256dh: string;

  @Prop({ required: true })
  auth: string;
}
export type PushSubscriptionDocument = PushSubscription & Document;
export const PushSubscriptionSchema = SchemaFactory.createForClass(PushSubscription);
