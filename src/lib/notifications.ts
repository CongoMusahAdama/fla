// Notifications: the bell list, the unread count, the number on the app icon,
// and turning on phone notifications. Works for signed-in people (token) and
// for guests, who are recognised by the id their browser keeps (see getDeviceId).

import { getDeviceId } from "./community";

export type AppNotification = {
  _id: string;
  title: string;
  message: string;
  isRead: boolean;
  type?: string;
  link?: string;
  createdAt: string;
};

const api = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
const auth = (token: string): HeadersInit => ({ Authorization: `Bearer ${token}` });
const deviceQuery = () => `deviceId=${encodeURIComponent(getDeviceId())}`;

const GUEST_BELL_KEY = 'fla-guest-bell';
export const GUEST_BELL_EVENT = 'fla-guest-bell';

/** Guests only see a bell once they follow a vendor or comment, so there's something to be told about. */
export function guestBellWanted(): boolean {
  try {
    return localStorage.getItem(GUEST_BELL_KEY) === '1';
  } catch {
    return false;
  }
}

export function enableGuestBell() {
  try {
    localStorage.setItem(GUEST_BELL_KEY, '1');
    window.dispatchEvent(new Event(GUEST_BELL_EVENT));
  } catch {}
}

export async function fetchUnreadCount(token: string | null): Promise<number> {
  const url = token ? `${api()}/notifications/unread-count` : `${api()}/notifications/guest/unread-count?${deviceQuery()}`;
  const res = await fetch(url, { headers: token ? auth(token) : {}, cache: 'no-store' });
  if (!res.ok) return 0;
  const data = await res.json().catch(() => ({}));
  return Number(data?.unread || 0);
}

export async function fetchNotifications(token: string | null): Promise<AppNotification[]> {
  const url = token ? `${api()}/notifications/my-notifications` : `${api()}/notifications/guest?${deviceQuery()}`;
  const res = await fetch(url, { headers: token ? auth(token) : {}, cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

export async function markAllNotificationsRead(token: string | null) {
  const init: RequestInit = token
    ? { method: 'PATCH', headers: auth(token) }
    : { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId: getDeviceId() }) };
  await fetch(`${api()}/notifications/${token ? 'read-all' : 'guest/read-all'}`, init).catch(() => {});
}

/** The red number on the installed app's icon (Android and iPhone home-screen apps). */
export function setAppIconBadge(count: number) {
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {}
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type PushResult = 'on' | 'denied' | 'unsupported' | 'unavailable' | 'needs-install';

/** Ask permission (must be called from a tap) and register this phone for notifications.
 *  With no token, the phone is registered as a guest (by its browser id). */
export async function enablePushNotifications(token: string | null): Promise<PushResult> {
  if (!pushSupported()) return isIOS() && !isStandaloneApp() ? 'needs-install' : 'unsupported';
  const keyRes = await fetch(`${api()}/notifications/push/public-key`).catch(() => null);
  const key = keyRes?.ok ? String((await keyRes.json().catch(() => ({})))?.key || '') : '';
  if (!key) return 'unavailable';

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  return (await registerThisPhone(token, key)) ? 'on' : 'unavailable';
}

/** Sends this phone's push address to FLA, for the account (token) or the guest. */
async function registerThisPhone(token: string | null, key: string): Promise<boolean> {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  }
  const res = token
    ? await fetch(`${api()}/notifications/push/subscribe`, {
        method: 'POST',
        headers: { ...auth(token), 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      })
    : await fetch(`${api()}/notifications/push/subscribe-guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...sub.toJSON(), deviceId: getDeviceId() }),
      });
  return res.ok;
}

const SYNC_KEY = 'fla-push-synced';

/**
 * Quietly keeps this phone registered when notifications are already allowed:
 * after signing in or out, or when the phone renews its push address. Never asks.
 * Runs at most once a day per account/guest, unless the push address changed.
 */
export async function syncPushSubscription(token: string | null) {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    const who = token ? `user:${token.slice(-16)}` : `device:${getDeviceId()}`;
    const stamp = `${who}|${sub?.endpoint || 'none'}`;
    const last = JSON.parse(localStorage.getItem(SYNC_KEY) || '{}');
    if (last.stamp === stamp && Date.now() - Number(last.at || 0) < 24 * 3600 * 1000) return;
    const keyRes = await fetch(`${api()}/notifications/push/public-key`).catch(() => null);
    const key = keyRes?.ok ? String((await keyRes.json().catch(() => ({})))?.key || '') : '';
    if (!key) return;
    if (await registerThisPhone(token, key)) {
      const fresh = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      localStorage.setItem(SYNC_KEY, JSON.stringify({ stamp: `${who}|${fresh?.endpoint || 'none'}`, at: Date.now() }));
    }
  } catch {}
}

export function pushPermission(): NotificationPermission | 'unsupported' {
  if (!pushSupported()) return 'unsupported';
  return Notification.permission;
}

export function notificationTimeAgo(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
