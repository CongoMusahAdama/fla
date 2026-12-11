"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, MapPin } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AreaSuggest } from "@/components/AreaSuggest";
import { GHANA_REGIONS } from "@/lib/ghana-regions";
import { CommunityFeed } from "@/components/community/CommunityFeed";
import { readCookie, writeOrClearCookie } from "@/lib/site-cookies";

// The Community keeps its own place filter, separate from the marketplace.
const COOKIE = { region: "fla_community_region", city: "fla_community_city", area: "fla_community_area" };

const inputClass =
  "w-full h-11 px-4 bg-white border border-slate-200 rounded-2xl text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-lemon/30";

export default function CommunityPage() {
  const { user } = useAuth();
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [restored, setRestored] = useState(false);

  // Bring back the last city, area and region after a refresh.
  useEffect(() => {
    setRegion(readCookie(COOKIE.region));
    setCity(readCookie(COOKIE.city));
    setArea(readCookie(COOKIE.area));
    setRestored(true);
  }, []);

  // Save them whenever they change, and forget them when cleared.
  useEffect(() => {
    if (!restored) return;
    writeOrClearCookie(COOKIE.region, region);
    writeOrClearCookie(COOKIE.city, city);
    writeOrClearCookie(COOKIE.area, area);
  }, [restored, region, city, area]);

  const isVendor = user?.role === "vendor";
  const filtered = !!(region || city || area);

  return (
    <main className="min-h-screen bg-slate-50 pt-24 pb-28">
      <div className="max-w-2xl mx-auto px-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900">
          <ArrowLeft className="w-3.5 h-3.5" />
          Marketplace
        </Link>
        <h1 className="mt-3 font-heading text-3xl sm:text-4xl font-bold text-slate-900">Community</h1>
        <p className="mt-1 text-slate-500">
          Ideas, tips and updates from vendors across Ghana. Everyone can like and comment.
        </p>

        <div className="mt-5 bg-white border border-slate-100 rounded-3xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <AreaSuggest value={city} region={region} kind="city" onChange={setCity} placeholder="City" inputClassName={inputClass} />
          <AreaSuggest value={area} region={region} kind="area" onChange={setArea} placeholder="Area" inputClassName={inputClass} />
          <div className="relative">
            <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-lemon pointer-events-none" />
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className={`${inputClass} pl-10 appearance-none cursor-pointer`}
            >
              <option value="">All regions</option>
              {GHANA_REGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setRegion("");
                setCity("");
                setArea("");
              }}
              className="sm:col-span-3 text-[11px] font-bold uppercase tracking-wider text-red-500 py-1"
            >
              Clear filters
            </button>
          )}
        </div>

        {isVendor && (
          <p className="mt-4 text-xs text-slate-500">
            You can post from here or from <Link href="/vendor?tab=community" className="font-semibold underline">your dashboard</Link>.
          </p>
        )}

        <div className="mt-4">
          {restored && <CommunityFeed region={region} city={city} area={area} showComposer={isVendor && !filtered} />}
        </div>
      </div>
    </main>
  );
}
