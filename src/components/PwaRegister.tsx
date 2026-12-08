"use client";

import { useEffect } from "react";

export type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

declare global {
  interface Window {
    __flaInstallPrompt?: InstallPromptEvent | null;
  }
}

/**
 * Registers the service worker so the site can be installed as the Flamingo app,
 * and keeps Android's one-time "you can install this" event for the install guide.
 */
export function PwaRegister() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__flaInstallPrompt = e as InstallPromptEvent;
      window.dispatchEvent(new Event("fla-install-available"));
    };
    const onInstalled = () => {
      window.__flaInstallPrompt = null;
      window.dispatchEvent(new Event("fla-install-available"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
