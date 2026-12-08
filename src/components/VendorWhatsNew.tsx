"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { EyeOff, Heart, MessagesSquare, MousePointerClick, Smartphone, Sparkles, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isStandaloneApp } from "@/lib/notifications";
import { InstallAppGuideModal } from "./InstallAppGuide";

/** Change this when there is a new update to announce; each vendor sees it once. */
const UPDATE_KEY = "fla-whats-new-2026-12";

const ITEMS = [
  {
    icon: MessagesSquare,
    title: "Community",
    text: "Post ideas, tips and updates with photos. Buyers and vendors can like and comment, and every post links to your shop.",
  },
  {
    icon: MousePointerClick,
    title: "Fairer clicks",
    text: "Each buyer uses one click per month. If they come back the same month, it's free. Your clicks never expire.",
  },
  {
    icon: EyeOff,
    title: "Hide your price",
    text: 'Turn off "Price" on a product and buyers see "Ask for price".',
  },
  {
    icon: Heart,
    title: "Buy now + notifications",
    text: "Buyers now tap Buy now to reach you. The bell tells you when someone comments on your post.",
  },
];

/** A one-time "what's new" popup for vendors after an update. */
export function VendorWhatsNew() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    if (isLoading || user?.role !== "vendor" || pathname?.startsWith("/auth")) return;
    let seen = false;
    try {
      seen = localStorage.getItem(UPDATE_KEY) === "1";
    } catch {}
    if (seen) return;
    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, [user?.role, isLoading, pathname]);

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(UPDATE_KEY, "1");
    } catch {}
  };

  if (guide) return <InstallAppGuideModal onClose={() => setGuide(false)} />;
  if (!show) return null;

  const installed = isStandaloneApp();

  return (
    <div className="fixed inset-0 z-[10055] bg-black/50 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto animate-in slide-in-from-bottom-10 fade-in duration-300">
        <div className="relative bg-brand-lemon p-6">
          <Sparkles className="w-8 h-8 text-slate-900" />
          <p className="mt-2 font-heading text-2xl font-bold text-slate-900">What&apos;s new on FLA</p>
          <p className="text-sm text-slate-800">We listened to vendors. Here&apos;s what changed.</p>
          <button type="button" onClick={close} aria-label="Close" className="absolute top-3 right-3 p-2 text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ul className="p-6 space-y-4">
          {ITEMS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="w-10 h-10 rounded-2xl bg-slate-900 text-brand-lemon flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </span>
              <span>
                <span className="block font-bold text-slate-900">{title}</span>
                <span className="block text-sm text-slate-600 leading-relaxed">{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="px-6 pb-6 space-y-2">
          {!installed && (
            <button
              type="button"
              onClick={() => {
                close();
                setGuide(true);
              }}
              className="w-full h-12 rounded-full bg-slate-900 text-brand-lemon font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              Install the Flamingo app
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              close();
              router.push("/vendor?tab=community");
            }}
            className="w-full h-12 rounded-full border-2 border-slate-900 text-slate-900 font-black uppercase tracking-widest text-xs"
          >
            Make my first post
          </button>
          <button type="button" onClick={close} className="w-full py-2 text-xs font-semibold text-slate-400">
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
