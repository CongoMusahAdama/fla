import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { normalizeWhatsAppPhone } from '../common/whatsapp.util';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CommunityComment,
  CommunityCommentDocument,
  CommunityLike,
  CommunityLikeDocument,
  CommunityPost,
  CommunityPostDocument,
} from './community.schemas';
import { COMMUNITY_MAX_IMAGES, CreateCommunityCommentDto, CreateCommunityPostDto } from './community.dto';

type Actor = { userId?: string; role?: string } | undefined;

const PAGE_SIZE = 15;
const VENDOR_FIELDS = 'shopName name storeSlug profileImage';

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function actorKeyFor(actor: Actor, deviceId?: string): string | null {
  if (actor?.userId) return `user:${actor.userId}`;
  const device = String(deviceId || '').trim();
  if (/^[A-Za-z0-9_-]{8,80}$/.test(device)) return `device:${device}`;
  return null;
}

@Injectable()
export class CommunityService {
  private readonly logger = new Logger(CommunityService.name);

  constructor(
    @InjectModel(CommunityPost.name) private postModel: Model<CommunityPostDocument>,
    @InjectModel(CommunityComment.name) private commentModel: Model<CommunityCommentDocument>,
    @InjectModel(CommunityLike.name) private likeModel: Model<CommunityLikeDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  /** Public feed, newest first, filtered by the vendor's region, city or area. */
  async listPosts(
    query: { region?: string; city?: string; area?: string; vendorId?: string; page?: string; deviceId?: string },
    actor: Actor,
  ) {
    const filters: Record<string, unknown> = {};
    const region = String(query.region || '').trim();
    const city = String(query.city || '').trim();
    const area = String(query.area || '').trim();
    if (region) filters.region = region;
    // City matches from the start (Tamale), area anywhere in the name.
    if (city) filters.city = new RegExp(`^${escapeRegex(city)}`, 'i');
    if (area) filters.area = new RegExp(escapeRegex(area), 'i');
    if (query.vendorId && Types.ObjectId.isValid(query.vendorId)) {
      filters.vendorId = new Types.ObjectId(query.vendorId);
    }

    const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
    const [posts, total] = await Promise.all([
      this.postModel
        .find(filters)
        .sort({ createdAt: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .populate('vendorId', VENDOR_FIELDS)
        .lean()
        .exec(),
      this.postModel.countDocuments(filters).exec(),
    ]);

    const key = actorKeyFor(actor, query.deviceId);
    let liked = new Set<string>();
    if (key && posts.length) {
      const likes = await this.likeModel
        .find({ actorKey: key, postId: { $in: posts.map((p: any) => p._id) } })
        .select('postId')
        .lean()
        .exec();
      liked = new Set(likes.map((l: any) => String(l.postId)));
    }

    return {
      posts: posts
        .filter((p: any) => p.vendorId) // vendor account was removed
        .map((p: any) => this.shapePost(p, liked.has(String(p._id)))),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    };
  }

  async createPost(dto: CreateCommunityPostDto, actor: Actor) {
    if (actor?.role !== 'vendor' || !actor.userId) {
      throw new ForbiddenException('Only vendors can post in the community.');
    }
    const text = String(dto.text || '').trim();
    if (!text) throw new BadRequestException('Write something. Photos alone cannot be posted.');
    const images = (dto.images || [])
      .map((url) => String(url || '').trim())
      .filter((url) => /^https:\/\//i.test(url))
      .slice(0, COMMUNITY_MAX_IMAGES);

    const vendor = await this.userModel
      .findById(actor.userId)
      .select('region city area status')
      .lean()
      .exec();
    if (!vendor) throw new NotFoundException('Vendor not found');
    if ((vendor as any).status && (vendor as any).status !== 'active') {
      throw new ForbiddenException('Your shop must be active to post.');
    }

    const post = await this.postModel.create({
      vendorId: new Types.ObjectId(actor.userId),
      text,
      images,
      region: (vendor as any).region || '',
      city: (vendor as any).city || '',
      area: (vendor as any).area || '',
    });
    const full = await this.postModel.findById(post._id).populate('vendorId', VENDOR_FIELDS).lean().exec();
    return this.shapePost(full, false);
  }

  /** The vendor who posted it, or an admin, can delete a post. */
  async deletePost(postId: string, actor: Actor) {
    const post = await this.findPostOr404(postId);
    const isOwner = actor?.userId && String(post.vendorId) === String(actor.userId);
    if (!isOwner && actor?.role !== 'admin') {
      throw new ForbiddenException('You cannot delete this post.');
    }
    await Promise.all([
      this.postModel.deleteOne({ _id: post._id }).exec(),
      this.commentModel.deleteMany({ postId: post._id }).exec(),
      this.likeModel.deleteMany({ postId: post._id }).exec(),
    ]);
    return { deleted: true };
  }

  /** Twitter-style heart: tap to like, tap again to unlike. */
  async toggleLike(postId: string, actor: Actor, deviceId?: string) {
    const post = await this.findPostOr404(postId);
    const key = actorKeyFor(actor, deviceId);
    if (!key) throw new BadRequestException('Could not identify this device.');

    const removed = await this.likeModel.findOneAndDelete({ postId: post._id, actorKey: key }).exec();
    if (removed) {
      const updated = await this.postModel
        .findOneAndUpdate({ _id: post._id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } }, { new: true })
        .select('likeCount')
        .lean()
        .exec();
      return { liked: false, likeCount: Number((updated as any)?.likeCount ?? 0) };
    }
    try {
      await this.likeModel.create({ postId: post._id, actorKey: key });
    } catch (err: any) {
      // A quick double tap: the like already exists.
      if (err?.code !== 11000) throw err;
      return { liked: true, likeCount: post.likeCount };
    }
    const updated = await this.postModel
      .findByIdAndUpdate(post._id, { $inc: { likeCount: 1 } }, { new: true })
      .select('likeCount')
      .lean()
      .exec();
    return { liked: true, likeCount: Number((updated as any)?.likeCount ?? 1) };
  }

  async listComments(postId: string) {
    const post = await this.findPostOr404(postId);
    const comments = await this.commentModel
      .find({ postId: post._id })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean()
      .exec();
    return comments.map((c: any) => this.shapeComment(c));
  }

  /** Vendors, signed-in buyers, or guests with a name and WhatsApp number. */
  async addComment(postId: string, dto: CreateCommunityCommentDto, actor: Actor) {
    const post = await this.findPostOr404(postId);
    const text = String(dto.text || '').trim();
    if (!text) throw new BadRequestException('Write a comment.');

    const data: Partial<CommunityComment> & Record<string, unknown> = { postId: post._id as Types.ObjectId, text };

    // A reply hangs under a top-level comment. Replying to a reply joins the same thread.
    let parent: any = null;
    if (dto.parentId) {
      if (!Types.ObjectId.isValid(dto.parentId)) throw new BadRequestException('That comment no longer exists.');
      parent = await this.commentModel.findById(dto.parentId).lean().exec();
      if (!parent || String(parent.postId) !== String(post._id)) {
        throw new BadRequestException('That comment no longer exists.');
      }
      data.parentId = (parent.parentId || parent._id) as Types.ObjectId;
      data.replyToName = parent.authorName;
    }

    if (actor?.userId) {
      const user = await this.userModel
        .findById(actor.userId)
        .select('name shopName role storeSlug')
        .lean()
        .exec();
      if (!user) throw new NotFoundException('Account not found');
      const isVendor = (user as any).role === 'vendor';
      data.userId = new Types.ObjectId(actor.userId);
      data.isVendor = isVendor;
      data.authorName = (isVendor && (user as any).shopName) || (user as any).name || 'FLA user';
      if (isVendor && (user as any).storeSlug) data.storeSlug = (user as any).storeSlug;
    } else {
      const name = String(dto.name || '').trim();
      const phone = normalizeWhatsAppPhone(dto.phone);
      if (!name) throw new BadRequestException('Enter your name.');
      if (!phone) throw new BadRequestException('Enter your WhatsApp number.');
      data.authorName = name;
      data.authorPhone = phone;
    }

    const comment = await this.commentModel.create(data);
    await this.postModel.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } }).exec();

    // Tell the vendor about a new comment, and the person replied to about a reply.
    // Nobody is notified about their own words. Guests have no account, so they can't be notified.
    const ownerId = String(post.vendorId);
    const me = String(data.userId || '');
    const preview = text.length > 80 ? `${text.slice(0, 80)}…` : text;
    const notify = (userId: string, title: string, link: string) =>
      this.notifications
        ?.create(userId, { title, message: preview, type: 'community', link })
        .catch((err) => this.logger.warn(`Comment notification failed: ${err?.message || err}`));

    const repliedToId = parent?.userId ? String(parent.userId) : '';
    if (repliedToId && repliedToId !== me) {
      const isVendorTarget = repliedToId === ownerId || parent?.isVendor;
      notify(repliedToId, `${data.authorName} replied to your comment`, isVendorTarget ? '/vendor?tab=community' : '/community');
    }
    if (ownerId !== me && ownerId !== repliedToId) {
      notify(ownerId, `${data.authorName} commented on your post`, '/vendor?tab=community');
    }
    return this.shapeComment(comment.toObject());
  }

  /** Admin, the vendor who owns the post, or the signed-in author can delete a comment. */
  async deleteComment(commentId: string, actor: Actor) {
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException('Comment not found');
    const comment = await this.commentModel.findById(commentId).lean().exec();
    if (!comment) throw new NotFoundException('Comment not found');
    const post = await this.postModel.findById(comment.postId).select('vendorId').lean().exec();

    const uid = actor?.userId ? String(actor.userId) : '';
    const allowed =
      actor?.role === 'admin' ||
      (uid && post && String(post.vendorId) === uid) ||
      (uid && comment.userId && String(comment.userId) === uid);
    if (!allowed) throw new ForbiddenException('You cannot delete this comment.');

    // Deleting a comment also removes the replies under it.
    const replies = await this.commentModel.deleteMany({ parentId: comment._id }).exec();
    await this.commentModel.deleteOne({ _id: comment._id }).exec();
    const removed = 1 + (replies.deletedCount || 0);
    const live = await this.postModel.findById(comment.postId).select('commentCount').lean().exec();
    await this.postModel
      .updateOne(
        { _id: comment.postId },
        { $set: { commentCount: Math.max(0, Number((live as any)?.commentCount || 0) - removed) } },
      )
      .exec();
    return { deleted: true, removed };
  }

  /** Admin HQ: every post, newest first, searchable by text, shop name or place. */
  async adminListPosts(query: { search?: string; page?: string }, actor: Actor) {
    if (actor?.role !== 'admin') throw new ForbiddenException('Admins only.');
    const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
    const size = 20;
    const filters: Record<string, unknown> = {};
    const search = String(query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      const vendors = await this.userModel
        .find({ role: 'vendor', $or: [{ shopName: rx }, { name: rx }] })
        .select('_id')
        .limit(200)
        .lean()
        .exec();
      filters.$or = [
        { text: rx },
        { city: rx },
        { area: rx },
        { region: rx },
        { vendorId: { $in: vendors.map((v: any) => v._id) } },
      ];
    }
    const [posts, total] = await Promise.all([
      this.postModel
        .find(filters)
        .sort({ createdAt: -1 })
        .skip((page - 1) * size)
        .limit(size)
        .populate('vendorId', VENDOR_FIELDS)
        .lean()
        .exec(),
      this.postModel.countDocuments(filters).exec(),
    ]);
    return {
      posts: posts.map((p: any) => this.shapePost(p, false)),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / size)),
    };
  }

  private async findPostOr404(postId: string) {
    if (!Types.ObjectId.isValid(postId)) throw new NotFoundException('Post not found');
    const post = await this.postModel.findById(postId).lean().exec();
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  private shapePost(p: any, likedByMe: boolean) {
    const v = p?.vendorId || {};
    return {
      _id: String(p._id),
      text: p.text,
      images: p.images || [],
      region: p.region || '',
      city: p.city || '',
      area: p.area || '',
      likeCount: p.likeCount || 0,
      commentCount: p.commentCount || 0,
      likedByMe,
      createdAt: p.createdAt,
      vendor: {
        _id: String(v._id || ''),
        shopName: v.shopName || v.name || 'Vendor',
        storeSlug: v.storeSlug || '',
        profileImage: v.profileImage || '',
      },
    };
  }

  /** Never exposes the guest's phone number. */
  private shapeComment(c: any) {
    return {
      _id: String(c._id),
      text: c.text,
      authorName: c.authorName,
      isVendor: !!c.isVendor,
      storeSlug: c.storeSlug || '',
      userId: c.userId ? String(c.userId) : '',
      parentId: c.parentId ? String(c.parentId) : '',
      replyToName: c.replyToName || '',
      createdAt: c.createdAt,
    };
  }
}
