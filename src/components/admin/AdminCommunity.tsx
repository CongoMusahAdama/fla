"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Eye, Heart, MessageCircle, Search, Trash2, X } from "lucide-react";
import { CommunityPost, deleteCommunityPost, fetchAdminCommunityPosts, placeLine, timeAgo } from "@/lib/community";
import { CommunityPostCard } from "@/components/community/CommunityPostCard";

/** Admin HQ: every community post, with search, view and delete. */
export default function AdminCommunity({ token }: { token: string | null }) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<CommunityPost | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await fetchAdminCommunityPosts(token, search, page);
      setPosts(data.posts);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Could not load posts", text: err?.message, confirmButtonColor: "#0f172a" });
    } finally {
      setLoading(false);
    }
  }, [token, search, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const remove = async (p: CommunityPost) => {
    if (!token) return;
    const ok = await Swal.fire({
      title: "Delete this post?",
      text: `"${p.text.slice(0, 80)}${p.text.length > 80 ? "…" : ""}" by ${p.vendor.shopName}. Its comments and likes go too.`,
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#dc2626",
    });
    if (!ok.isConfirmed) return;
    try {
      await deleteCommunityPost(p._id, token);
      setPosts((list) => list.filter((x) => x._id !== p._id));
      setTotal((n) => Math.max(0, n - 1));
      if (viewing?._id === p._id) setViewing(null);
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Could not delete", text: err?.message, confirmButtonColor: "#0f172a" });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight">Community Posts</h1>
          <p className="text-slate-500 text-sm mt-1">
            {total} post{total === 1 ? "" : "s"}
            {search.trim() ? " matching search" : ""}
            {loading ? " · loading…" : ""}
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search text, vendor, city…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full h-12 pl-10 pr-4 bg-white border border-slate-300 text-base sm:text-sm outline-none focus:border-slate-900"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-left min-w-[720px]">
          <thead className="bg-[#0f2744] text-white">
            <tr className="text-xs font-medium">
              <th className="px-5 py-4 w-12">S/N</th>
              <th className="px-5 py-4">Post</th>
              <th className="px-5 py-4">Vendor</th>
              <th className="px-5 py-4">Activity</th>
              <th className="px-5 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!loading && posts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-16 text-center text-sm text-slate-400">
                  {search.trim() ? "No posts match that search." : "No community posts yet."}
                </td>
              </tr>
            ) : (
              posts.map((p, i) => (
                <tr key={p._id} className="align-top hover:bg-slate-50">
                  <td className="px-5 py-4 text-sm text-slate-400">{(page - 1) * 20 + i + 1}</td>
                  <td className="px-5 py-4">
                    <div className="flex gap-3 max-w-md">
                      {p.images[0] ? (
                        <img src={p.images[0]} alt="" className="w-14 h-14 object-cover border border-slate-200 shrink-0" />
                      ) : (
                        <div className="w-14 h-14 bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center text-[10px] text-slate-400">Text</div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm text-slate-900 line-clamp-2 break-words">{p.text}</p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {timeAgo(p.createdAt)}
                          {p.images.length > 1 ? ` · ${p.images.length} photos` : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-semibold text-slate-900">{p.vendor.shopName}</p>
                    <p className="text-[11px] text-slate-400">{placeLine(p) || "—"}</p>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 mr-3"><Heart className="w-3.5 h-3.5 text-rose-500" />{p.likeCount}</span>
                    <span className="inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5 text-sky-600" />{p.commentCount}</span>
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setViewing(p)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:border-slate-900 mr-2"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(p)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 border border-red-200 bg-white text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage((n) => n - 1)} className="h-10 px-4 border border-slate-300 bg-white text-sm disabled:opacity-40">
            Previous
          </button>
          <span className="text-sm text-slate-500 px-2">Page {page} of {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((n) => n + 1)} className="h-10 px-4 border border-slate-300 bg-white text-sm disabled:opacity-40">
            Next
          </button>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-[10060] bg-black/50 flex items-start justify-center p-3 overflow-y-auto" role="dialog" aria-modal="true" onClick={() => setViewing(null)}>
          <div className="w-full max-w-xl my-8" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end mb-2">
              <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow">
                <X className="w-4 h-4" />
              </button>
            </div>
            <CommunityPostCard
              post={viewing}
              onDeleted={(id) => {
                setPosts((list) => list.filter((x) => x._id !== id));
                setTotal((n) => Math.max(0, n - 1));
                setViewing(null);
              }}
            />
            <p className="mt-2 text-center text-xs text-white/80">Tap 💬 to see comments. Use 🗑 to delete a comment or reply.</p>
          </div>
        </div>
      )}
    </div>
  );
}
