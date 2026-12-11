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
}
export type CommunityCommentDocument = CommunityComment & Document;
export const CommunityCommentSchema = SchemaFactory.createForClass(CommunityComment);
CommunityCommentSchema.index({ postId: 1, createdAt: 1 });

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
