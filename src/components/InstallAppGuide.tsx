"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { isIOS, isStandaloneApp } from "@/lib/notifications";

/** Set NEXT_PUBLIC_APK_URL to offer the Android APK download as well. */
const APK_URL = process.env.NEXT_PUBLIC_APK_URL || "";

function useInstallState() {
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const sync = () => {
      setCanPrompt(!!window.__flaInstallPrompt);
      setInstalled(isStandaloneApp());
    };
    sync();
    window.addEventListener("fla-install-available", sync);
    return () => window.removeEventListener("fla-install-available", sync);
  }, []);
  return { canPrompt, installed };
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 items-start">
      <span className="w-7 h-7 rounded-full bg-slate-900 text-brand-lemon text-xs font-black flex items-center justify-center shrink-0">{n}</span>
      <span className="text-sm text-slate-700 leading-relaxed pt-0.5">{children}</span>
    </li>
  );
}

/** Step-by-step install help for iPhone and Android, with a one-tap install when the phone allows it. */
export function InstallAppGuideModal({ onClose }: { onClose: () => void }) {
  const { canPrompt } = useInstallState();
  const ios = isIOS();

  const installNow = async () => {
    const p = window.__flaInstallPrompt;
    if (!p) return;
    await p.prompt();
    const choice = await p.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (choice.outcome === "accepted") {
      window.__flaInstallPrompt = null;
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[10060] bg-black/50 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="relative bg-[#0f2744] text-white p-6 flex items-center gap-4">
          <img src="/icons/icon-192.png" alt="" className="w-16 h-16 rounded-2xl shadow-lg" />
          <div>
            <p className="font-heading text-xl font-bold">Get the Flamingo app</p>
            <p className="text-white/70 text-sm">Faster, full-screen, and you get notified about comments.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2 text-white/70 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {canPrompt && (
            <button
              type="button"
              onClick={installNow}
              className="w-full h-14 rounded-full bg-brand-lemon text-slate-900 font-black uppercase tracking-widest text-sm flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              Install now
            </button>
          )}

          {ios ? (
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">On iPhone (use Safari)</p>
              <ol className="space-y-3">
                <Step n={1}>
                  Tap the <strong>Share</strong> button <Share className="inline w-4 h-4 -mt-1 text-sky-600" /> at the bottom of Safari.
                </Step>
                <Step n={2}>
                  Scroll down and tap <strong>Add to Home Screen</strong> <PlusSquare className="inline w-4 h-4 -mt-1" />.
                </Step>
                <Step n={3}>
                  Tap <strong>Add</strong>. Flamingo appears on your home screen. Open it from there.
                </Step>
                <Step n={4}>
                  In the app, tap the <strong>bell</strong> and turn on notifications.
                </Step>
              </ol>
            </div>
          ) : (
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">
                {canPrompt ? "Or install from Chrome's menu" : "On Android (use Chrome)"}
              </p>
              <ol className="space-y-3">
                <Step n={1}>
                  Tap the <strong>menu</strong> <MoreVertical className="inline w-4 h-4 -mt-1" /> at the top right of Chrome.
                </Step>
                <Step n={2}>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </Step>
                <Step n={3}>
                  Tap <strong>Install</strong>. Open Flamingo from your home screen and tap the <strong>bell</strong> to turn on notifications.
                </Step>
              </ol>
              {APK_URL && (
                <a
                  href={APK_URL}
                  className="mt-5 w-full h-12 rounded-full border-2 border-slate-900 text-slate-900 font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4" />
                  Download Android app (APK)
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Banner for the vendor dashboard. Hidden once the app is installed or dismissed. */
export function InstallAppCard() {
  const { installed } = useInstallState();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem("fla-install-card-hidden") === "1");
    } catch {
      setHidden(false);
    }
  }, []);

  if (installed || hidden) return null;

  return (
    <>
      <div className="relative flex items-center gap-4 p-4 sm:p-5 rounded-3xl bg-[#0f2744] text-white shadow-lg">
        <img src="/icons/icon-192.png" alt="" className="w-12 h-12 rounded-2xl shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-bold">Install the Flamingo app</p>
          <p className="text-xs text-white/70">Open your shop in one tap and get notified when buyers comment.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="shrink-0 px-4 py-2.5 rounded-full bg-brand-lemon text-slate-900 text-[11px] font-black uppercase tracking-widest"
        >
          Show me how
        </button>
        <button
          type="button"
          aria-label="Hide"
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem("fla-install-card-hidden", "1");
            } catch {}
          }}
          className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white text-slate-500 shadow flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {open && <InstallAppGuideModal onClose={() => setOpen(false)} />}
    </>
  );
}
