import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { normalizeWhatsAppPhone } from '../common/whatsapp.util';
import { NotificationsService } from '../notifications/notifications.service';
import { Recipient, isValidDeviceId } from '../notifications/recipient';
import {
  CommunityFollow,
  CommunityFollowDocument,
  CommunityReminder,
  CommunityReminderDocument,
  CommunityComment,
  CommunityCommentDocument,
  CommunityLike,
  CommunityLikeDocument,
  CommunityCommentLike,
  CommunityCommentLikeDocument,
  CommunityLikeNotice,
  CommunityLikeNoticeDocument,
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

/** "user:<id>" → account, "device:<id>" → guest phone. */
function recipientFromKey(key: string): Recipient | null {
  if (key.startsWith('user:')) return { userId: key.slice(5) };
  if (key.startsWith('device:')) return { deviceId: key.slice(7) };
  return null;
}

const postLink = (postId: unknown) => `/community/post/${String(postId)}`;
const preview = (text: string, n = 80) => (text.length > n ? `${text.slice(0, n).trimEnd()}…` : text);
const DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class CommunityService {
  private readonly logger = new Logger(CommunityService.name);

  constructor(
    @InjectModel(CommunityPost.name) private postModel: Model<CommunityPostDocument>,
    @InjectModel(CommunityComment.name) private commentModel: Model<CommunityCommentDocument>,
    @InjectModel(CommunityLike.name) private likeModel: Model<CommunityLikeDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @Optional() private readonly notifications?: NotificationsService,
    @InjectModel(CommunityFollow.name) private followModel?: Model<CommunityFollowDocument>,
    @InjectModel(CommunityReminder.name) private reminderModel?: Model<CommunityReminderDocument>,
    @InjectModel(CommunityCommentLike.name) private commentLikeModel?: Model<CommunityCommentLikeDocument>,
    @InjectModel(CommunityLikeNotice.name) private likeNoticeModel?: Model<CommunityLikeNoticeDocument>,
  ) {}

  /** Which of these vendors the viewer follows. */
  private async followedVendorIds(key: string | null, vendorIds: string[]): Promise<Set<string>> {
    if (!key || !vendorIds.length || !this.followModel) return new Set();
    const rows = await this.followModel
      .find({ actorKey: key, active: true, vendorId: { $in: vendorIds.map((id) => new Types.ObjectId(id)) } })
      .select('vendorId')
      .lean()
      .exec();
    return new Set(rows.map((r: any) => String(r.vendorId)));
  }

  /** One post with its "liked" and "following" state, for the post page a notification opens. */
  async getPost(postId: string, actor: Actor, deviceId?: string) {
    if (!Types.ObjectId.isValid(postId)) throw new NotFoundException('Post not found');
    const post = await this.postModel.findById(postId).populate('vendorId', VENDOR_FIELDS).lean().exec();
    if (!post || !(post as any).vendorId) throw new NotFoundException('This post was removed.');
    const key = actorKeyFor(actor, deviceId);
    const liked = key ? !!(await this.likeModel.exists({ postId: post._id, actorKey: key })) : false;
    const vendorId = String((post as any).vendorId._id);
    const following = await this.followedVendorIds(key, [vendorId]);
    return this.shapePost(post, liked, following.has(vendorId));
  }

  /** Which of these shops the viewer follows, for Follow buttons on product cards and store pages. */
  async followingStatus(vendorIds: string[], actor: Actor, deviceId?: string) {
    const ids = [...new Set(vendorIds.map((id) => String(id).trim()))]
      .filter((id) => Types.ObjectId.isValid(id))
      .slice(0, 100);
    const followed = await this.followedVendorIds(actorKeyFor(actor, deviceId), ids);
    return { following: [...followed] };
  }

  /** Follow or unfollow a vendor. The vendor is told about a new follower once per person. */
  async toggleFollow(vendorId: string, actor: Actor, deviceId?: string) {
    if (!this.followModel) throw new BadRequestException('Following is not available.');
    if (!Types.ObjectId.isValid(vendorId)) throw new NotFoundException('Vendor not found');
    const vendor = await this.userModel.findById(vendorId).select('role shopName').lean().exec();
    if (!vendor || (vendor as any).role !== 'vendor') throw new NotFoundException('Vendor not found');
    const key = actorKeyFor(actor, deviceId);
    if (!key) throw new BadRequestException('Could not identify this device.');
    if (key === `user:${vendorId}`) throw new BadRequestException('You cannot follow your own shop.');

    const vid = new Types.ObjectId(vendorId);
    const existing = await this.followModel.findOne({ vendorId: vid, actorKey: key }).exec();
    let following: boolean;
    let isFirstFollow = false;
    if (existing) {
      existing.active = !existing.active;
      await existing.save();
      following = existing.active;
    } else {
      try {
        await this.followModel.create({ vendorId: vid, actorKey: key, active: true });
        isFirstFollow = true;
      } catch (err: any) {
        if (err?.code !== 11000) throw err; // a quick double tap
      }
      following = true;
    }

    if (isFirstFollow && this.notifications) {
      let who = 'Someone';
      if (actor?.userId) {
        const u = await this.userModel.findById(actor.userId).select('name shopName role').lean().exec();
        who = ((u as any)?.role === 'vendor' && (u as any)?.shopName) || (u as any)?.name || who;
      }
      await this.notifications
        .notify({ userId: vendorId }, {
          title: `${who} started following you`,
          message: 'They will be told when you post in the Community.',
          type: 'community',
          link: '/vendor?tab=community',
        })
        .catch((err) => this.logger.warn(`Follow notification failed: ${err?.message || err}`));
    }

    const followerCount = await this.followModel.countDocuments({ vendorId: vid, active: true }).exec();
    return { following, followerCount };
  }

  /** The vendor's own numbers for the dashboard. */
  async myStats(actor: Actor) {
    if (actor?.role !== 'vendor' || !actor.userId) throw new ForbiddenException('Vendors only.');
    const vid = new Types.ObjectId(actor.userId);
    const [followers, totals] = await Promise.all([
      this.followModel ? this.followModel.countDocuments({ vendorId: vid, active: true }).exec() : 0,
      this.postModel
        .aggregate([
          { $match: { vendorId: vid } },
          { $group: { _id: null, posts: { $sum: 1 }, likes: { $sum: '$likeCount' }, comments: { $sum: '$commentCount' } } },
        ])
        .exec(),
    ]);
    const t = totals[0] || { posts: 0, likes: 0, comments: 0 };
    return { followers, posts: t.posts, likes: t.likes, comments: t.comments };
  }

  /** Tell a vendor's followers about their new post. Products never trigger this, only community posts. */
  private async notifyFollowers(
    vendorId: string,
    shopName: string,
    postId: unknown,
    text: string,
    pics: { icon?: string; image?: string } = {},
  ) {
    if (!this.followModel || !this.notifications) return;
    const rows = await this.followModel
      .find({ vendorId: new Types.ObjectId(vendorId), active: true })
      .select('actorKey')
      .lean()
      .exec();
    const recipients = rows
      .map((r: any) => recipientFromKey(r.actorKey))
      .filter((r): r is Recipient => !!r && !('userId' in r && r.userId === vendorId));
    if (!recipients.length) return;
    await this.notifications.notifyMany(recipients, {
      title: `${shopName} posted`,
      message: preview(text),
      type: 'community',
      link: postLink(postId),
      ...(pics.icon ? { icon: pics.icon } : {}),
      ...(pics.image ? { image: pics.image } : {}),
    });
  }

  /**
   * Run by the daily job: a gentle nudge to vendors who haven't posted for a
   * week, at most once a week each. Skips vendors who joined in the last 3 days.
   */
  async sendPostReminders(limit = 200) {
    if (!this.reminderModel || !this.notifications) return { reminded: 0 };
    const now = Date.now();
    const weekAgo = new Date(now - 7 * DAY);
    const [recentPosters, recentlyReminded] = await Promise.all([
      this.postModel.distinct('vendorId', { createdAt: { $gte: weekAgo } }).exec(),
      this.reminderModel.distinct('vendorId', { lastSentAt: { $gte: weekAgo } }).exec(),
    ]);
    const skip = [...recentPosters, ...recentlyReminded];
    const vendors = await this.userModel
      .find({
        role: 'vendor',
        status: 'active',
        createdAt: { $lte: new Date(now - 3 * DAY) },
        _id: { $nin: skip },
      })
      .select('_id')
      .limit(limit)
      .lean()
      .exec();

    const remindOne = async (v: any) => {
      const followers = this.followModel
        ? await this.followModel.countDocuments({ vendorId: v._id, active: true }).exec()
        : 0;
      // Record first, so a slow phone push can never cause a second reminder tomorrow.
      await this.reminderModel!
        .updateOne({ vendorId: v._id }, { $set: { lastSentAt: new Date() } }, { upsert: true })
        .exec();
      await this.notifications!
        .notify({ userId: String(v._id) }, {
          title: followers > 0 ? `Your ${followers} follower${followers === 1 ? ' is' : 's are'} waiting` : 'Share something with buyers',
          message: 'Post a tip, new stock or an idea in the Community. It brings buyers back to your shop.',
          type: 'community',
          link: '/vendor?tab=community',
        })
        .catch(() => undefined);
    };
    // Batches of 20 at once keep the daily job well inside its time limit.
    for (let i = 0; i < vendors.length; i += 20) {
      await Promise.all(vendors.slice(i, i + 20).map(remindOne));
    }
    return { reminded: vendors.length };
  }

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
    const vendorIds = [...new Set(posts.filter((p: any) => p.vendorId).map((p: any) => String(p.vendorId._id)))];
    const following = await this.followedVendorIds(key, vendorIds);

    return {
      posts: posts
        .filter((p: any) => p.vendorId) // vendor account was removed
        .map((p: any) => this.shapePost(p, liked.has(String(p._id)), following.has(String(p.vendorId._id)))),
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
    const shopName = (full as any)?.vendorId?.shopName || (full as any)?.vendorId?.name || 'A vendor';
    const pics = { icon: (full as any)?.vendorId?.profileImage || '', image: (full as any)?.images?.[0] || '' };
    await this.notifyFollowers(actor.userId!, shopName, post._id, text, pics).catch((err) =>
      this.logger.warn(`Follower notifications failed: ${err?.message || err}`),
    );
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
      this.commentLikeModel?.deleteMany({ postId: post._id }).exec(),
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
    const owner = recipientFromKey(`user:${String(post.vendorId)}`);
    if (owner && key !== `user:${String(post.vendorId)}`) {
      await this.announceLike(`post:${String(post._id)}:${key}`, owner, key, 'liked your post', post.text, post._id);
    }
    return { liked: true, likeCount: Number((updated as any)?.likeCount ?? 1) };
  }

  /** Heart on a comment or reply. Same rules as post likes. */
  async toggleCommentLike(commentId: string, actor: Actor, deviceId?: string) {
    if (!this.commentLikeModel) throw new BadRequestException('Likes are not available.');
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException('Comment not found');
    const comment = await this.commentModel.findById(commentId).lean().exec();
    if (!comment) throw new NotFoundException('Comment not found');
    const key = actorKeyFor(actor, deviceId);
    if (!key) throw new BadRequestException('Could not identify this device.');

    const removed = await this.commentLikeModel.findOneAndDelete({ commentId: comment._id, actorKey: key }).exec();
    if (removed) {
      const updated = await this.commentModel
        .findOneAndUpdate({ _id: comment._id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } }, { new: true })
        .select('likeCount')
        .lean()
        .exec();
      return { liked: false, likeCount: Number((updated as any)?.likeCount ?? 0) };
    }
    try {
      await this.commentLikeModel.create({ commentId: comment._id, postId: comment.postId, actorKey: key });
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
      return { liked: true, likeCount: Number((comment as any).likeCount || 0) };
    }
    const updated = await this.commentModel
      .findByIdAndUpdate(comment._id, { $inc: { likeCount: 1 } }, { new: true })
      .select('likeCount')
      .lean()
      .exec();

    // Tell the comment's author: their account, or the guest phone that wrote it.
    const authorKey = comment.userId
      ? `user:${String(comment.userId)}`
      : (comment as any).deviceId
        ? `device:${String((comment as any).deviceId)}`
        : '';
    const author = authorKey ? recipientFromKey(authorKey) : null;
    if (author && authorKey !== key) {
      await this.announceLike(
        `comment:${String(comment._id)}:${key}`,
        author,
        key,
        comment.parentId ? 'liked your reply' : 'liked your comment',
        comment.text,
        comment.postId,
      );
    }
    return { liked: true, likeCount: Number((updated as any)?.likeCount ?? 1) };
  }

  /**
   * In-app only (the bell), never a phone ping, and only the first time this
   * person likes this post or comment, so unlike/like again doesn't repeat it.
   */
  private async announceLike(noticeKey: string, to: Recipient, likerKey: string, what: string, text: string, postId: unknown) {
    if (!this.notifications || !this.likeNoticeModel) return;
    try {
      await this.likeNoticeModel.create({ key: noticeKey });
    } catch (err: any) {
      if (err?.code === 11000) return; // already announced
      this.logger.warn(`Like notice failed: ${err?.message || err}`);
      return;
    }
    let who = 'Someone';
    if (likerKey.startsWith('user:')) {
      const u = await this.userModel.findById(likerKey.slice(5)).select('name shopName role').lean().exec();
      who = ((u as any)?.role === 'vendor' && (u as any)?.shopName) || (u as any)?.name || who;
    }
    await this.notifications
      .notify(to, { title: `${who} ${what}`, message: preview(String(text || '')), type: 'community', link: postLink(postId), push: false })
      .catch((err) => this.logger.warn(`Like notification failed: ${err?.message || err}`));
  }

  async listComments(postId: string, actor?: Actor, deviceId?: string) {
    const post = await this.findPostOr404(postId);
    const comments = await this.commentModel
      .find({ postId: post._id })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean()
      .exec();
    const key = actorKeyFor(actor, deviceId);
    const liked = new Set<string>();
    if (key && this.commentLikeModel && comments.length) {
      const rows = await this.commentLikeModel
        .find({ postId: post._id, actorKey: key })
        .select('commentId')
        .lean()
        .exec();
      rows.forEach((r: any) => liked.add(String(r.commentId)));
    }
    return comments.map((c: any) => this.shapeComment(c, { key, liked: liked.has(String(c._id)) }));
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
      // Private: lets us tell this guest's phone when someone replies.
      if (isValidDeviceId(dto.deviceId)) data.deviceId = dto.deviceId;
    }

    const comment = await this.commentModel.create(data);
    await this.postModel.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } }).exec();

    // Tell the vendor about a new comment, and the person replied to (account or guest phone)
    // about a reply. Every notification opens the post itself. Nobody hears about their own words.
    const ownerId = String(post.vendorId);
    const me = String(data.userId || '');
    const myDevice = String(data.deviceId || '');
    const link = postLink(post._id);
    const notify = (to: Recipient, title: string) =>
      this.notifications
        ?.notify(to, { title, message: preview(text), type: 'community', link })
        .catch((err) => this.logger.warn(`Comment notification failed: ${err?.message || err}`));

    const tasks: Promise<unknown>[] = [];
    const repliedToUser = parent?.userId ? String(parent.userId) : '';
    const repliedToDevice = !repliedToUser && parent?.deviceId ? String(parent.deviceId) : '';
    if (repliedToUser && repliedToUser !== me) {
      tasks.push(notify({ userId: repliedToUser }, `${data.authorName} replied to your comment`) as Promise<unknown>);
    } else if (repliedToDevice && repliedToDevice !== myDevice) {
      tasks.push(notify({ deviceId: repliedToDevice }, `${data.authorName} replied to your comment`) as Promise<unknown>);
    }
    if (ownerId !== me && ownerId !== repliedToUser) {
      tasks.push(notify({ userId: ownerId }, `${data.authorName} commented on your post`) as Promise<unknown>);
    }
    // Wait, so a serverless function doesn't stop before the notifications go out.
    await Promise.all(tasks);
    return this.shapeComment(comment.toObject(), {
      key: actorKeyFor(actor, String(data.deviceId || '') || undefined),
      liked: false,
    });
  }

  /** Admin, the vendor who owns the post, or the signed-in author can delete a comment. */
  async deleteComment(commentId: string, actor: Actor, deviceId?: string) {
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException('Comment not found');
    const comment = await this.commentModel.findById(commentId).lean().exec();
    if (!comment) throw new NotFoundException('Comment not found');
    const post = await this.postModel.findById(comment.postId).select('vendorId').lean().exec();

    const uid = actor?.userId ? String(actor.userId) : '';
    const allowed =
      actor?.role === 'admin' ||
      (uid && post && String(post.vendorId) === uid) ||
      (uid && comment.userId && String(comment.userId) === uid) ||
      // A guest can remove what they wrote from the same phone.
      (!comment.userId && !!(comment as any).deviceId && isValidDeviceId(deviceId) && (comment as any).deviceId === deviceId);
    if (!allowed) throw new ForbiddenException('You cannot delete this comment.');

    // Deleting a comment also removes the replies under it.
    const replyIds = (await this.commentModel.find({ parentId: comment._id }).select('_id').lean().exec()).map((r: any) => r._id);
    await this.commentLikeModel?.deleteMany({ commentId: { $in: [comment._id, ...replyIds] } }).exec();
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

  private shapePost(p: any, likedByMe: boolean, followingVendor = false) {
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
      followingVendor,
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
  private shapeComment(c: any, viewer?: { key: string | null; liked: boolean }) {
    const key = viewer?.key || '';
    const mine =
      !!key &&
      ((c.userId && key === `user:${String(c.userId)}`) || (!c.userId && c.deviceId && key === `device:${String(c.deviceId)}`));
    return {
      _id: String(c._id),
      text: c.text,
      authorName: c.authorName,
      isVendor: !!c.isVendor,
      storeSlug: c.storeSlug || '',
      userId: c.userId ? String(c.userId) : '',
      parentId: c.parentId ? String(c.parentId) : '',
      replyToName: c.replyToName || '',
      likeCount: c.likeCount || 0,
      likedByMe: !!viewer?.liked,
      mine: !!mine,
      createdAt: c.createdAt,
    };
  }
}
