"use client";

import { useEffect, useState } from "react";
import { Heart, MessageCircle, Newspaper, Users } from "lucide-react";
import { CommunityStats, fetchMyCommunityStats } from "@/lib/community";

/** The vendor's Community numbers, with followers first. */
export function CommunityStatsCard({ token }: { token: string | null }) {
  const [stats, setStats] = useState<CommunityStats | null>(null);

  useEffect(() => {
    if (!token) return;
    fetchMyCommunityStats(token).then(setStats).catch(() => setStats(null));
  }, [token]);

  const items = [
    { label: "Followers", value: stats?.followers, icon: Users, big: true },
    { label: "Posts", value: stats?.posts, icon: Newspaper },
    { label: "Likes", value: stats?.likes, icon: Heart },
    { label: "Comments", value: stats?.comments, icon: MessageCircle },
  ];

  return (
    <div className="bg-[#0f2744] text-white rounded-3xl p-5">
      <div className="grid grid-cols-4 gap-2">
        {items.map(({ label, value, icon: Icon, big }) => (
          <div key={label} className={`rounded-2xl p-3 ${big ? "bg-brand-lemon text-slate-900" : "bg-white/10"}`}>
            <Icon className="w-4 h-4 opacity-70" />
            <p className="mt-1 text-xl sm:text-2xl font-black leading-none">{value ?? "–"}</p>
            <p className={`mt-1 text-[10px] font-bold uppercase tracking-wider ${big ? "text-slate-800" : "text-white/60"}`}>{label}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-white/70">
        Your followers get a notification every time you post here. Product uploads don&apos;t notify them.
      </p>
    </div>
  );
}
