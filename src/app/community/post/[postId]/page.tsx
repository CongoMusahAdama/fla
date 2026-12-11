"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CommunityPostCard } from "@/components/community/CommunityPostCard";
import { CommunityPost, fetchCommunityPost } from "@/lib/community";

/** One Community post with its comments open. Notifications link here. */
export default function CommunityPostPage() {
  const { postId } = useParams<{ postId: string }>();
  const { token, isLoading } = useAuth();
  const router = useRouter();
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isLoading || !postId) return;
    let cancelled = false;
    fetchCommunityPost(postId, token)
      .then((p) => !cancelled && setPost(p))
      .catch((err) => !cancelled && setError(err?.message || "This post could not be loaded."));
    return () => {
      cancelled = true;
    };
  }, [postId, token, isLoading]);

  return (
    <main className="min-h-screen bg-slate-50 pt-24 pb-28">
      <div className="max-w-2xl mx-auto px-4">
        <Link
          href="/community"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Community
        </Link>

        <div className="mt-4">
          {error ? (
            <div className="bg-white border border-slate-100 rounded-3xl p-8 text-center">
              <p className="font-bold text-slate-900">{error}</p>
              <p className="mt-1 text-sm text-slate-500">It may have been removed by the vendor or by FLA.</p>
              <Link href="/community" className="mt-4 inline-block px-5 py-2.5 rounded-full bg-slate-900 text-white text-sm font-bold">
                See the Community
              </Link>
            </div>
          ) : post ? (
            <CommunityPostCard post={post} startWithComments onDeleted={() => router.replace("/community")} />
          ) : (
            <div className="bg-white border border-slate-100 rounded-3xl p-5 animate-pulse">
              <div className="flex gap-3">
                <div className="w-11 h-11 rounded-full bg-slate-100" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-3 w-1/3 bg-slate-100 rounded" />
                  <div className="h-3 w-1/4 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="mt-4 h-3 w-full bg-slate-100 rounded" />
              <div className="mt-2 h-3 w-2/3 bg-slate-100 rounded" />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
