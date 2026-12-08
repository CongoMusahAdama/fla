"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { Bell, BellRing } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  AppNotification,
  enablePushNotifications,
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTimeAgo,
  pushPermission,
  setAppIconBadge,
} from "@/lib/notifications";

const POLL_MS = 60_000;

/**
 * Bell with a red unread count. Also keeps the number on the installed app's
 * icon in sync, and offers to turn on phone notifications.
 */
export function NotificationBell({ className = "", tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const { token, isAuthenticated } = useAuth();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [permission, setPermission] = useState<string>("unsupported");
  const wrapRef = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async () => {
    if (!token) return;
    const n = await fetchUnreadCount(token).catch(() => 0);
    setUnread(n);
    setAppIconBadge(n);
  }, [token]);

  useEffect(() => {
    if (!token) {
      setAppIconBadge(0);
      return;
    }
    setPermission(pushPermission());
    refreshCount();
    const t = setInterval(refreshCount, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && refreshCount();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token, refreshCount]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  if (!isAuthenticated || !token) return null;

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) setItems(await fetchNotifications(token));
  };

  const openItem = async (n: AppNotification) => {
    if (!n.isRead) {
      markNotificationRead(n._id, token);
      setItems((list) => (list || []).map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      const left = Math.max(0, unread - 1);
      setUnread(left);
      setAppIconBadge(left);
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const readAll = async () => {
    await markAllNotificationsRead(token);
    setItems((list) => (list || []).map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    setAppIconBadge(0);
  };

  const turnOnPush = async () => {
    const result = await enablePushNotifications(token).catch(() => "unavailable" as const);
    setPermission(pushPermission());
    const messages: Record<string, [string, string]> = {
      on: ["Notifications are on", "You'll get a message on this phone when someone comments on your post."],
      denied: ["Notifications are blocked", "Allow notifications for this app in your phone settings, then try again."],
      "needs-install": ["Install the app first", "On iPhone, add Flamingo to your Home Screen and open it from there to turn on notifications."],
      unsupported: ["Not supported", "This browser can't show notifications. Try the installed Flamingo app."],
      unavailable: ["Not available yet", "Phone notifications aren't switched on for FLA yet. Try again later."],
    };
    const [title, text] = messages[result] || messages.unavailable;
    Swal.fire({ icon: result === "on" ? "success" : "info", title, text, confirmButtonColor: "#0f172a" });
  };

  const iconColor = tone === "dark" ? "text-brand-lemon" : "text-slate-800";

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `${unread} unread notifications` : "Notifications"}
        className={`relative p-2 rounded-full ${iconColor} hover:bg-slate-100/60`}
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 max-h-[70vh] bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden z-[130] flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <p className="font-bold text-slate-900">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs font-semibold text-slate-500 hover:text-slate-900">
                Mark all read
              </button>
            )}
          </div>

          {permission === "default" && (
            <button
              type="button"
              onClick={turnOnPush}
              className="mx-4 mt-3 flex items-center gap-3 p-3 rounded-2xl bg-brand-lemon/30 text-left"
            >
              <BellRing className="w-5 h-5 text-slate-900 shrink-0" />
              <span className="text-xs font-semibold text-slate-800">
                Turn on phone notifications so you never miss a comment.
              </span>
            </button>
          )}

          <div className="overflow-y-auto">
            {items === null ? (
              <p className="p-6 text-sm text-slate-400">Loading…</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-sm text-slate-400 text-center">You&apos;re all caught up.</p>
            ) : (
              items.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => openItem(n)}
                  className={`w-full text-left px-5 py-3.5 border-b border-slate-50 last:border-0 hover:bg-slate-50 flex gap-3 ${n.isRead ? "" : "bg-sky-50/50"}`}
                >
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.isRead ? "bg-transparent" : "bg-rose-500"}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{n.title}</span>
                    <span className="block text-sm text-slate-600 line-clamp-2">{n.message}</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">{notificationTimeAgo(n.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
