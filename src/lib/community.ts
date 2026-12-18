// Client helpers for the vendor community (posts, likes, comments).

export const COMMUNITY_MAX_IMAGES = 4;

export type CommunityPost = {
  _id: string;
  text: string;
  images: string[];
  region: string;
  city: string;
  area: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  /** Whether this person (or guest phone) follows the vendor. */
  followingVendor: boolean;
  createdAt: string;
  vendor: { _id: string; shopName: string; storeSlug: string; profileImage: string };
};

export type CommunityComment = {
  _id: string;
  text: string;
  authorName: string;
  isVendor: boolean;
  storeSlug: string;
  userId: string;
  /** Set on a reply: the top-level comment it sits under. */
  parentId: string;
  replyToName: string;
  likeCount: number;
  likedByMe: boolean;
  /** Written by the person viewing (their account, or this guest phone). */
  mine: boolean;
  createdAt: string;
};

export type CommunityPage = { posts: CommunityPost[]; total: number; page: number; totalPages: number };

const api = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

const DEVICE_KEY = 'fla-community-device';
const GUEST_KEY = 'fla-community-guest';

/** A random id this browser keeps so a guest's like counts once. */
export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

/** Remembers a guest's name and number so they only type it once. */
export function getSavedGuest(): { name: string; phone: string } {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (raw) {
      const v = JSON.parse(raw);
      return { name: String(v?.name || ''), phone: String(v?.phone || '') };
    }
  } catch {}
  return { name: '', phone: '' };
}

export function saveGuest(name: string, phone: string) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ name, phone }));
  } catch {}
}

function headers(token?: string | null, json = false): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function read<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new Error(msg || 'Something went wrong. Try again.');
  }
  return data as T;
}

export async function fetchCommunityPosts(
  filters: { region?: string; city?: string; area?: string; vendorId?: string; page?: number },
  token?: string | null,
): Promise<CommunityPage> {
  const q = new URLSearchParams();
  if (filters.region) q.set('region', filters.region);
  if (filters.city) q.set('city', filters.city);
  if (filters.area) q.set('area', filters.area);
  if (filters.vendorId) q.set('vendorId', filters.vendorId);
  q.set('page', String(filters.page || 1));
  const device = getDeviceId();
  if (device) q.set('deviceId', device);
  const res = await fetch(`${api()}/community/posts?${q}`, { headers: headers(token), cache: 'no-store' });
  return read<CommunityPage>(res);
}

export async function createCommunityPost(text: string, images: string[], token: string) {
  const res = await fetch(`${api()}/community/posts`, {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify({ text, images }),
  });
  return read<CommunityPost>(res);
}

export async function deleteCommunityPost(postId: string, token: string) {
  const res = await fetch(`${api()}/community/posts/${postId}`, { method: 'DELETE', headers: headers(token) });
  return read<{ deleted: boolean }>(res);
}

export async function toggleCommunityLike(postId: string, token?: string | null) {
  const res = await fetch(`${api()}/community/posts/${postId}/like`, {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify(token ? {} : { deviceId: getDeviceId() }),
  });
  return read<{ liked: boolean; likeCount: number }>(res);
}

export async function fetchCommunityComments(postId: string, token?: string | null) {
  const q = new URLSearchParams();
  const device = token ? '' : getDeviceId();
  if (device) q.set('deviceId', device);
  const res = await fetch(`${api()}/community/posts/${postId}/comments?${q}`, {
    headers: headers(token),
    cache: 'no-store',
  });
  return read<CommunityComment[]>(res);
}

export async function toggleCommentLike(commentId: string, token?: string | null) {
  const res = await fetch(`${api()}/community/comments/${commentId}/like`, {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify(token ? {} : { deviceId: getDeviceId() }),
  });
  return read<{ liked: boolean; likeCount: number }>(res);
}

export async function addCommunityComment(
  postId: string,
  body: { text: string; name?: string; phone?: string; parentId?: string },
  token?: string | null,
) {
  const payload: Record<string, string> = { text: body.text };
  if (body.parentId) payload.parentId = body.parentId;
  if (!token) {
    payload.name = body.name || '';
    payload.phone = body.phone || '';
    // So the guest can be told when someone replies. Never shown publicly.
    const device = getDeviceId();
    if (device) payload.deviceId = device;
  }
  const res = await fetch(`${api()}/community/posts/${postId}/comments`, {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify(payload),
  });
  return read<CommunityComment>(res);
}

/** One post, for the page a notification opens. */
export async function fetchCommunityPost(postId: string, token?: string | null) {
  const device = getDeviceId();
  const q = device ? `?deviceId=${encodeURIComponent(device)}` : '';
  const res = await fetch(`${api()}/community/posts/${postId}${q}`, { headers: headers(token), cache: 'no-store' });
  return read<CommunityPost>(res);
}

/** Follow or unfollow a vendor. Guests are remembered by this browser. */
export async function toggleFollowVendor(vendorId: string, token?: string | null) {
  const res = await fetch(`${api()}/community/vendors/${vendorId}/follow`, {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify(token ? {} : { deviceId: getDeviceId() }),
  });
  const data = await read<{ following: boolean; followerCount: number }>(res);
  followCache.set(vendorId, data.following);
  return data;
}

/** Every card for the same vendor shows the same Follow state. */
export const FOLLOW_EVENT = 'fla-follow-changed';
export type FollowChange = { vendorId: string; following: boolean };

// Follow state for product cards and store pages. Cards that appear together
// are looked up in one request instead of one each.
const followCache = new Map<string, boolean>();
let followCacheToken: string | null | undefined;
let followQueue = new Map<string, ((following: boolean) => void)[]>();
let followTimer: ReturnType<typeof setTimeout> | null = null;

async function flushFollowQueue(token: string | null) {
  const queue = followQueue;
  followQueue = new Map();
  followTimer = null;
  const ids = [...queue.keys()];
  let followed = new Set<string>();
  try {
    const q = new URLSearchParams({ vendorIds: ids.join(',') });
    if (!token) q.set('deviceId', getDeviceId());
    const res = await fetch(`${api()}/community/vendors/following?${q}`, { headers: headers(token), cache: 'no-store' });
    followed = new Set((await read<{ following: string[] }>(res)).following);
    ids.forEach((id) => followCache.set(id, followed.has(id)));
  } catch {
    // Show "Follow"; a tap still asks the server.
  }
  queue.forEach((waiters, id) => waiters.forEach((done) => done(followed.has(id))));
}

/** Whether this person (or guest phone) follows the shop. */
export function isFollowingVendor(vendorId: string, token?: string | null): Promise<boolean> {
  const who = token || null;
  if (followCacheToken !== who) {
    followCache.clear();
    followCacheToken = who;
  }
  const known = followCache.get(vendorId);
  if (known !== undefined) return Promise.resolve(known);
  return new Promise((resolve) => {
    followQueue.set(vendorId, [...(followQueue.get(vendorId) || []), resolve]);
    if (followQueue.size >= 100) {
      if (followTimer) clearTimeout(followTimer);
      flushFollowQueue(who);
    } else if (!followTimer) {
      followTimer = setTimeout(() => flushFollowQueue(who), 40);
    }
  });
}

export type CommunityStats = { followers: number; posts: number; likes: number; comments: number };

export async function fetchMyCommunityStats(token: string) {
  const res = await fetch(`${api()}/community/me/stats`, { headers: headers(token), cache: 'no-store' });
  return read<CommunityStats>(res);
}

/** Admin HQ: every post, searchable. */
export async function fetchAdminCommunityPosts(token: string, search: string, page: number) {
  const q = new URLSearchParams({ page: String(page) });
  if (search.trim()) q.set('search', search.trim());
  const res = await fetch(`${api()}/community/admin/posts?${q}`, { headers: headers(token), cache: 'no-store' });
  return read<CommunityPage>(res);
}

/** Signed-in people use their account; guests prove it's their comment with this phone's id. */
export async function deleteCommunityComment(commentId: string, token?: string | null) {
  const q = token ? '' : `?deviceId=${encodeURIComponent(getDeviceId())}`;
  const res = await fetch(`${api()}/community/comments/${commentId}${q}`, { method: 'DELETE', headers: headers(token) });
  return read<{ deleted: boolean; removed?: number }>(res);
}

/** "5m", "3h", "2d", or a date, like a social feed. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const s = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function placeLine(p: { area?: string; city?: string; region?: string }): string {
  return [p.area, p.city, p.region].filter(Boolean).join(', ');
}
