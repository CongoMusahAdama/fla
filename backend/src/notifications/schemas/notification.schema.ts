import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type NotificationDocument = Notification & Document;

/**
 * Goes to an account (userId) or, for a guest who follows vendors without an
 * account, to their phone (deviceId). Exactly one of the two is set.
 */
@Schema({ timestamps: true })
export class Notification {
    @Prop({ type: Types.ObjectId, ref: 'User' })
    userId?: Types.ObjectId;

    /** Guest phone id (the random id the browser keeps). */
    @Prop()
    deviceId?: string;

    @Prop({ required: true })
    title: string;

    @Prop({ required: true })
    message: string;

    @Prop({ default: false })
    isRead: boolean;

    @Prop({ default: 'info' })
    type: string; // e.g., 'order', 'payment', 'system', 'community'

    /** Where tapping the notification goes, e.g. /community/post/<id> */
    @Prop()
    link?: string;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ userId: 1, isRead: 1 });
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ deviceId: 1, createdAt: -1 });
