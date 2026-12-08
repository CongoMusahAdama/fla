"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { isStandaloneApp } from "@/lib/notifications";

const TRIGGER = 80; // how far to pull, in pixels, before letting go refreshes
const MAX = 120;

/**
 * Pull down from the top to refresh, inside the installed app. Phone browsers
 * already do this themselves, so it only switches on in the app.
 */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!isStandaloneApp()) return;
    // Stop the phone's own bounce/refresh so they don't fight.
    document.documentElement.style.overscrollBehaviorY = "none";
    document.body.style.overscrollBehaviorY = "none";

    const blocked = (target: EventTarget | null) => {
      // Not while a popup is open or inside something that scrolls on its own.
      if (document.body.classList.contains("swal2-shown") || document.querySelector('[aria-modal="true"]')) return true;
      let el = target as HTMLElement | null;
      while (el && el !== document.body) {
        if (el.scrollTop > 0) return true;
        el = el.parentElement;
      }
      return false;
    };

    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || e.touches.length !== 1 || blocked(e.target)) {
        startY.current = null;
        return;
      }
      startY.current = e.touches[0].clientY;
      setDragging(true);
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0 || window.scrollY > 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const eased = Math.min(MAX, dy * 0.5);
      pullRef.current = eased;
      setPull(eased);
    };
    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      setDragging(false);
      if (pullRef.current >= TRIGGER) {
        setRefreshing(true);
        setPull(TRIGGER);
        navigator.vibrate?.(15);
        setTimeout(() => window.location.reload(), 250);
      } else {
        setPull(0);
      }
      pullRef.current = 0;
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  if (pull <= 0 && !refreshing) return null;
  const ready = pull >= TRIGGER;

  return (
    <div
      className="fixed left-1/2 top-0 z-[10070] pointer-events-none"
      style={{ transform: `translate(-50%, ${pull - 44}px)`, transition: dragging ? "none" : "transform .2s" }}
      aria-hidden="true"
    >
      <div className={`w-11 h-11 rounded-full shadow-lg flex items-center justify-center ${ready ? "bg-brand-lemon" : "bg-white"}`}>
        <RefreshCw
          className={`w-5 h-5 text-slate-900 ${refreshing ? "animate-spin" : ""}`}
          style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
        />
      </div>
    </div>
  );
}
