"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { CommunityPost, fetchCommunityPosts } from "@/lib/community";
import { CommunityPostCard } from "./CommunityPostCard";
import { CommunityComposer } from "./CommunityComposer";

type Props = {
  region?: string;
  city?: string;
  area?: string;
  /** Show only this vendor's posts (vendor dashboard). */
  vendorId?: string;
  /** Show the posting box at the top (vendors only). */
  showComposer?: boolean;
  emptyText?: string;
};

export function CommunityFeed({ region = "", city = "", area = "", vendorId = "", showComposer = false, emptyText }: Props) {
  const { token, user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(
    async (nextPage: number) => {
      const id = ++requestId.current;
      if (nextPage === 1) setLoading(true);
      else setLoadingMore(true);
      setError("");
      try {
        const data = await fetchCommunityPosts({ region, city, area, vendorId, page: nextPage }, token);
        if (id !== requestId.current) return; // a newer search replaced this one
        setPosts((list) => (nextPage === 1 ? data.posts : [...list, ...data.posts]));
        setPage(data.page);
        setTotalPages(data.totalPages);
      } catch (err: any) {
        if (id === requestId.current) setError(err?.message || "Could not load the community.");
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [region, city, area, vendorId, token],
  );

  // Wait a moment while someone is typing a city or area.
  useEffect(() => {
    const t = setTimeout(() => load(1), 300);
    return () => clearTimeout(t);
  }, [load]);

  const canPost = showComposer && user?.role === "vendor";

  return (
    <div className="space-y-4">
      {canPost && <CommunityComposer onPosted={(p) => setPosts((list) => [p, ...list])} />}

      {loading ? (
        Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-white border border-slate-100 rounded-3xl p-5 animate-pulse">
            <div className="flex gap-3">
              <div className="w-11 h-11 rounded-full bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 bg-slate-100 rounded" />
                <div className="h-3 w-1/4 bg-slate-100 rounded" />
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <div className="h-3 bg-slate-100 rounded" />
              <div className="h-3 w-4/5 bg-slate-100 rounded" />
            </div>
          </div>
        ))
      ) : error ? (
        <div className="py-16 text-center">
          <p className="font-bold text-slate-900">{error}</p>
          <button type="button" onClick={() => load(1)} className="mt-3 text-sm font-semibold text-slate-500 underline">
            Try again
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="py-16 text-center text-slate-400">
          <p className="font-heading text-lg font-bold text-slate-900">No posts yet</p>
          <p className="text-sm mt-1">{emptyText || "Try another city, area or region."}</p>
        </div>
      ) : (
        <>
          {posts.map((p) => (
            <CommunityPostCard key={p._id} post={p} onDeleted={(pid) => setPosts((list) => list.filter((x) => x._id !== pid))} />
          ))}
          {page < totalPages && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => load(page + 1)}
                disabled={loadingMore}
                className="px-8 py-3 rounded-full border border-slate-200 bg-white text-xs font-black uppercase tracking-widest text-slate-700 hover:border-slate-400 disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
