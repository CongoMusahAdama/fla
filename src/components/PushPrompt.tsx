"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  GUEST_BELL_EVENT,
  enablePushNotifications,
  guestBellWanted,
  isStandaloneApp,
  pushPermission,
} from "@/lib/notifications";

const DISMISS_KEY = "fla-push-prompt-dismissed";
const ASK_AGAIN_MS = 3 * 24 * 3600 * 1000;

/**
 * Inside the installed Flamingo app, asks once (then every few days if dismissed)
 * to turn on phone notifications, for people who have something to hear about:
 * anyone signed in, or a guest who follows a vendor or has commented.
 * The phone's own permission box only appears after they tap "Turn on".
 */
export function PushPrompt() {
  const { token, isAuthenticated, isLoading } = useAuth();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (isLoading) return;
    const check = () => {
      if (!isStandaloneApp() || pushPermission() !== "default") return setShow(false);
      if (!isAuthenticated && !guestBellWanted()) return setShow(false);
      const last = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (Date.now() - last < ASK_AGAIN_MS) return setShow(false);
      // Don't land on top of another popup (e.g. the vendor "What's new").
      if (document.querySelector(".swal2-container")) return;
      setShow(true);
    };
    const t = setTimeout(check, 6000);
    window.addEventListener(GUEST_BELL_EVENT, check);
    return () => {
      clearTimeout(t);
      window.removeEventListener(GUEST_BELL_EVENT, check);
    };
  }, [isAuthenticated, isLoading]);

  if (!show) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  const turnOn = async () => {
    setBusy(true);
    const result = await enablePushNotifications(isAuthenticated ? token : null).catch(() => "unavailable" as const);
    setBusy(false);
    if (result === "on") {
      setShow(false);
      return;
    }
    if (result === "denied") {
      setNote("Notifications are blocked. Allow them for Flamingo in your phone settings.");
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
      return;
    }
    setNote("Notifications aren't available on this phone right now. You'll still see them under the bell.");
  };

  return (
    <div className="fixed inset-x-3 bottom-4 z-[140] sm:left-auto sm:right-6 sm:w-96 bg-[#0f2744] text-white rounded-3xl shadow-2xl p-4 animate-in slide-in-from-bottom-4">
      <button type="button" onClick={dismiss} aria-label="Not now" className="absolute top-3 right-3 p-1 text-white/50 hover:text-white">
        <X className="w-4 h-4" />
      </button>
      <div className="flex gap-3 pr-6">
        <div className="w-10 h-10 rounded-2xl bg-brand-lemon flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5 text-slate-900" />
        </div>
        <div>
          <p className="font-bold">Turn on notifications</p>
          <p className="text-sm text-white/75">
            {isAuthenticated
              ? "Get a message on your phone when someone comments, replies or follows you."
              : "Get a message when vendors you follow post, or someone replies to you."}
          </p>
          {note && <p className="mt-2 text-xs text-brand-lemon">{note}</p>}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={turnOn}
          disabled={busy}
          className="flex-1 h-11 rounded-2xl bg-brand-lemon text-slate-900 font-bold text-sm active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "Turning on…" : "Turn on"}
        </button>
        <button type="button" onClick={dismiss} className="h-11 px-4 rounded-2xl bg-white/10 text-sm font-semibold">
          Not now
        </button>
      </div>
    </div>
  );
}
