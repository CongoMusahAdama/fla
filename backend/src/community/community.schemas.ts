import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

/**
 * A vendor's community post. Text is required; photos are optional extras.
 * Location is copied from the vendor when they post so the feed can be
 * searched by city, area and region.
 */
@Schema({ timestamps: true })
export class CommunityPost {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  vendorId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  text: string;

  @Prop({ type: [String], default: [] })
  images: string[];

  @Prop({ default: '' })
  region: string;

  @Prop({ default: '' })
  city: string;

  @Prop({ default: '' })
  area: string;

  @Prop({ default: 0 })
  likeCount: number;

  @Prop({ default: 0 })
  commentCount: number;
}

/** When a vendor was last nudged to post, so reminders stay rare. */
@Schema({ timestamps: true })
export class CommunityReminder {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  vendorId: Types.ObjectId;

  @Prop({ required: true })
  lastSentAt: Date;
}
export type CommunityReminderDocument = CommunityReminder & Document;
export const CommunityReminderSchema = SchemaFactory.createForClass(CommunityReminder);
export type CommunityPostDocument = CommunityPost & Document;
export const CommunityPostSchema = SchemaFactory.createForClass(CommunityPost);
CommunityPostSchema.index({ createdAt: -1 });
CommunityPostSchema.index({ region: 1, createdAt: -1 });

/** A comment from a vendor, a signed-in user, or a guest (name + WhatsApp number). */
@Schema({ timestamps: true })
export class CommunityComment {
  @Prop({ type: Types.ObjectId, ref: 'CommunityPost', required: true, index: true })
  postId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  text: string;

  /** Name shown publicly. */
  @Prop({ required: true, trim: true })
  authorName: string;

  /** Set when the commenter was signed in. */
  @Prop({ type: Types.ObjectId, ref: 'User' })
  userId?: Types.ObjectId;

  /** Guest WhatsApp number. Never returned to the public. */
  @Prop()
  authorPhone?: string;

  /** Guest browser id, used only to tell them about replies. Never returned. */
  @Prop()
  deviceId?: string;

  @Prop({ default: false })
  isVendor: boolean;

  /** Shop link when the commenter is a vendor. */
  @Prop()
  storeSlug?: string;

  /** Set on a reply: the top-level comment it sits under. */
  @Prop({ type: Types.ObjectId, ref: 'CommunityComment', index: true })
  parentId?: Types.ObjectId;

  /** Name of the person being replied to, shown as "@name". */
  @Prop()
  replyToName?: string;

  @Prop({ default: 0 })
  likeCount: number;
}
export type CommunityCommentDocument = CommunityComment & Document;
export const CommunityCommentSchema = SchemaFactory.createForClass(CommunityComment);
CommunityCommentSchema.index({ postId: 1, createdAt: 1 });

/**
 * Someone following a vendor: an account ("user:<id>") or a guest phone ("device:<id>").
 * Unfollowing keeps the row with active=false, so re-following never re-notifies the vendor.
 */
@Schema({ timestamps: true })
export class CommunityFollow {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  vendorId: Types.ObjectId;

  @Prop({ required: true })
  actorKey: string;

  @Prop({ default: true })
  active: boolean;
}
export type CommunityFollowDocument = CommunityFollow & Document;
export const CommunityFollowSchema = SchemaFactory.createForClass(CommunityFollow);
CommunityFollowSchema.index({ vendorId: 1, actorKey: 1 }, { unique: true });
CommunityFollowSchema.index({ vendorId: 1, active: 1 });
CommunityFollowSchema.index({ actorKey: 1, active: 1 });

/** One like per person per post. actorKey is "user:<id>" or "device:<id>". */
@Schema({ timestamps: true })
export class CommunityLike {
  @Prop({ type: Types.ObjectId, ref: 'CommunityPost', required: true })
  postId: Types.ObjectId;

  @Prop({ required: true })
  actorKey: string;
}
export type CommunityLikeDocument = CommunityLike & Document;
export const CommunityLikeSchema = SchemaFactory.createForClass(CommunityLike);
CommunityLikeSchema.index({ postId: 1, actorKey: 1 }, { unique: true });
CommunityLikeSchema.index({ actorKey: 1 });

/** One like per person per comment. actorKey is "user:<id>" or "device:<id>". */
@Schema({ timestamps: true })
export class CommunityCommentLike {
  @Prop({ type: Types.ObjectId, ref: 'CommunityComment', required: true })
  commentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'CommunityPost', required: true, index: true })
  postId: Types.ObjectId;

  @Prop({ required: true })
  actorKey: string;
}
export type CommunityCommentLikeDocument = CommunityCommentLike & Document;
export const CommunityCommentLikeSchema = SchemaFactory.createForClass(CommunityCommentLike);
CommunityCommentLikeSchema.index({ commentId: 1, actorKey: 1 }, { unique: true });

/**
 * Remembers that a like was already announced ("post:<id>:<actorKey>" or "comment:<id>:<actorKey>"),
 * so unliking and liking again never sends a second notification.
 */
@Schema({ timestamps: true })
export class CommunityLikeNotice {
  @Prop({ required: true, unique: true })
  key: string;
}
export type CommunityLikeNoticeDocument = CommunityLikeNotice & Document;
export const CommunityLikeNoticeSchema = SchemaFactory.createForClass(CommunityLikeNotice);
