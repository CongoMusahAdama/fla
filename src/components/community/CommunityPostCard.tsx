"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import { Check, Heart, MapPin, MessageCircle, Plus, Store, Trash2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  addCommunityComment,
  CommunityComment,
  CommunityPost,
  deleteCommunityComment,
  deleteCommunityPost,
  fetchCommunityComments,
  toggleCommentLike,
  FOLLOW_EVENT,
  FollowChange,
  getSavedGuest,
  placeLine,
  saveGuest,
  timeAgo,
  toggleCommunityLike,
  toggleFollowVendor,
} from "@/lib/community";
import { enableGuestBell, enablePushNotifications, pushPermission } from "@/lib/notifications";

type Props = {
  post: CommunityPost;
  onDeleted?: (postId: string) => void;
  /** Open the comments straight away (the page a notification opens). */
  startWithComments?: boolean;
};

export function CommunityPostCard({ post, onDeleted, startWithComments = false }: Props) {
  const { user, token } = useAuth();
  const myId = String(user?.id || user?._id || user?.userId || "");
  const isAdmin = user?.role === "admin";
  const isOwner = !!myId && myId === post.vendor._id;

  const [liked, setLiked] = useState(post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [pop, setPop] = useState(false);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommunityComment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);

  const shopHref = post.vendor.storeSlug ? `/store/${post.vendor.storeSlug}` : "";
  const longText = post.text.length > 280;

  const [following, setFollowing] = useState(post.followingVendor);
  const [followBusy, setFollowBusy] = useState(false);
  const canFollow = !isOwner;

  // Every card from the same vendor shows the same Follow state.
  useEffect(() => {
    const sync = (e: Event) => {
      const d = (e as CustomEvent<FollowChange>).detail;
      if (d?.vendorId === post.vendor._id) setFollowing(d.following);
    };
    window.addEventListener(FOLLOW_EVENT, sync);
    return () => window.removeEventListener(FOLLOW_EVENT, sync);
  }, [post.vendor._id]);

  /** After a follow or a guest comment, offer phone notifications once, if they're not decided yet. */
  const offerPhoneNotifications = async (why: string) => {
    if (pushPermission() !== "default") return;
    const res = await Swal.fire({
      title: "Get notified?",
      text: why,
      showCancelButton: true,
      confirmButtonText: "Turn on",
      cancelButtonText: "Not now",
      confirmButtonColor: "#0f172a",
      didOpen: (popup) => {
        popup.style.borderRadius = "28px";
      },
    });
    if (!res.isConfirmed) return;
    const result = await enablePushNotifications(token || null).catch(() => "unavailable" as const);
    if (result === "needs-install") {
      Swal.fire({
        icon: "info",
        title: "Install the app first",
        text: "On iPhone, add Flamingo to your Home Screen and open it from there. You'll still see updates under the bell.",
        confirmButtonColor: "#0f172a",
      });
    }
  };

  const follow = async () => {
    if (followBusy) return;
    const next = !following;
    setFollowBusy(true);
    setFollowing(next);
    try {
      const res = await toggleFollowVendor(post.vendor._id, token);
      setFollowing(res.following);
      window.dispatchEvent(new CustomEvent<FollowChange>(FOLLOW_EVENT, { detail: { vendorId: post.vendor._id, following: res.following } }));
      if (res.following) {
        if (!token) enableGuestBell();
        offerPhoneNotifications(`We'll let you know when ${post.vendor.shopName} posts something new.`);
      }
    } catch (err) {
      setFollowing(!next);
      Swal.fire({ icon: "error", title: "Could not follow", text: err instanceof Error ? err.message : undefined, confirmButtonColor: "#0f172a" });
    } finally {
      setFollowBusy(false);
    }
  };

  const like = async () => {
    // Update straight away, like Twitter, then confirm with the server.
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    if (next) {
      setPop(true);
      setTimeout(() => setPop(false), 300);
    }
    try {
      const res = await toggleCommunityLike(post._id, token);
      setLiked(res.liked);
      setLikeCount(res.likeCount);
    } catch {
      setLiked(!next);
      setLikeCount((c) => Math.max(0, c + (next ? -1 : 1)));
    }
  };

  const loadComments = useCallback(async () => {
    try {
      setComments(await fetchCommunityComments(post._id, token));
    } catch {
      setComments([]);
    }
  }, [post._id]);

  const openComments = async () => {
    const open = !showComments;
    setShowComments(open);
    if (open && comments === null) await loadComments();
  };

  useEffect(() => {
    if (!startWithComments) return;
    setShowComments(true);
    loadComments();
  }, [startWithComments, loadComments]);

  const askGuestDetails = async (): Promise<{ name: string; phone: string } | null> => {
    const saved = getSavedGuest();
    if (saved.name && saved.phone.replace(/\D/g, "").length >= 10) return saved;
    const res = await Swal.fire({
      title: "Before you comment",
      html:
        '<input id="cg-name" class="swal2-input" placeholder="Your name" maxlength="60" style="border-radius:18px">' +
        '<input id="cg-phone" class="swal2-input" placeholder="WhatsApp number (024XXXXXXX)" inputmode="numeric" maxlength="13" style="border-radius:18px">' +
        '<p style="font-size:12px;color:#64748b;margin-top:10px">Only your name is shown. Your number stays private.</p>',
      showCancelButton: true,
      confirmButtonText: "Continue",
      confirmButtonColor: "#0f172a",
      didOpen: (popup) => {
        popup.style.borderRadius = "28px";
        (popup.querySelector("#cg-name") as HTMLInputElement | null)?.setAttribute("value", saved.name);
        (popup.querySelector("#cg-phone") as HTMLInputElement | null)?.setAttribute("value", saved.phone);
      },
      preConfirm: () => {
        const name = (document.getElementById("cg-name") as HTMLInputElement)?.value.trim();
        const phone = (document.getElementById("cg-phone") as HTMLInputElement)?.value.trim();
        if (!name) return Swal.showValidationMessage("Enter your name");
        if ((phone || "").replace(/\D/g, "").length < 10) return Swal.showValidationMessage("Enter your WhatsApp number");
        return { name, phone };
      },
    });
    if (!res.isConfirmed || !res.value) return null;
    saveGuest(res.value.name, res.value.phone);
    return res.value;
  };

  const sendComment = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    let guest: { name: string; phone: string } | null = null;
    if (!token) {
      guest = await askGuestDetails();
      if (!guest) return;
    }
    setSending(true);
    try {
      const c = await addCommunityComment(post._id, { text, parentId: replyTo?.id, ...(guest || {}) }, token);
      setComments((list) => [...(list || []), c]);
      setCommentCount((n) => n + 1);
      setDraft("");
      setReplyTo(null);
      if (!token) {
        enableGuestBell();
        offerPhoneNotifications("We'll let you know when someone replies to you.");
      }
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Comment not sent", text: err?.message, confirmButtonColor: "#0f172a" });
    } finally {
      setSending(false);
    }
  };

  const removeComment = async (id: string) => {
    const hasReplies = (comments || []).some((c) => c.parentId === id);
    const ok = await Swal.fire({
      title: "Delete this comment?",
      text: hasReplies ? "The replies under it go too." : undefined,
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#dc2626",
    });
    if (!ok.isConfirmed) return;
    try {
      const res = await deleteCommunityComment(id, token);
      const removed = (res as { removed?: number }).removed || 1;
      setComments((list) => (list || []).filter((c) => c._id !== id && c.parentId !== id));
      setCommentCount((n) => Math.max(0, n - removed));
      if (replyTo?.id === id) setReplyTo(null);
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Could not delete", text: err?.message, confirmButtonColor: "#0f172a" });
    }
  };

  const removePost = async () => {
    if (!token) return;
    const ok = await Swal.fire({ title: "Delete this post?", text: "Its comments and likes go too.", showCancelButton: true, confirmButtonText: "Delete", confirmButtonColor: "#dc2626" });
    if (!ok.isConfirmed) return;
    try {
      await deleteCommunityPost(post._id, token);
      onDeleted?.(post._id);
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Could not delete", text: err?.message, confirmButtonColor: "#0f172a" });
    }
  };

  /** Heart on a comment: changes straight away, then the server confirms. */
  const likeComment = async (c: CommunityComment) => {
    const next = !c.likedByMe;
    const patch = (liked: boolean, count: number) =>
      setComments((list) => (list || []).map((x) => (x._id === c._id ? { ...x, likedByMe: liked, likeCount: count } : x)));
    patch(next, Math.max(0, (c.likeCount || 0) + (next ? 1 : -1)));
    try {
      const res = await toggleCommentLike(c._id, token);
      patch(res.liked, res.likeCount);
    } catch {
      patch(c.likedByMe, c.likeCount || 0);
    }
  };

  const startReply = (c: CommunityComment) => {
    setReplyTo({ id: c._id, name: c.authorName });
    setTimeout(() => draftRef.current?.focus(), 0);
  };

  const renderComment = (c: CommunityComment, isReply: boolean) => {
    const canDelete = c.mine || (!!token && (isAdmin || isOwner || (!!myId && c.userId === myId)));
    return (
      <div className="flex gap-2.5">
        <div className={`${isReply ? "w-7 h-7 text-[10px]" : "w-8 h-8 text-xs"} rounded-full bg-slate-100 flex items-center justify-center font-black text-slate-500 shrink-0`}>
          {c.authorName.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="bg-slate-50 rounded-2xl px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs">
              {c.isVendor && c.storeSlug ? (
                <Link href={`/store/${c.storeSlug}`} className="font-bold text-slate-900 hover:underline truncate">{c.authorName}</Link>
              ) : (
                <span className="font-bold text-slate-900 truncate">{c.authorName}</span>
              )}
              {c.isVendor && (
                <span className="px-1.5 py-0.5 rounded bg-brand-lemon text-[9px] font-black uppercase text-slate-900">Vendor</span>
              )}
              <span className="text-slate-400 shrink-0">· {timeAgo(c.createdAt)}</span>
              {canDelete && (
                <button type="button" onClick={() => removeComment(c._id)} aria-label="Delete comment" className="ml-auto text-slate-300 hover:text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">
              {isReply && c.replyToName && <span className="font-semibold text-sky-700">@{c.replyToName} </span>}
              {c.text}
            </p>
          </div>
          <div className="mt-0.5 ml-3 flex items-center gap-4">
            <button
              type="button"
              onClick={() => likeComment(c)}
              aria-pressed={c.likedByMe}
              aria-label={c.likedByMe ? "Unlike comment" : "Like comment"}
              className={`inline-flex items-center gap-1 text-[11px] font-bold transition-colors ${c.likedByMe ? "text-rose-500" : "text-slate-500 hover:text-rose-500"}`}
            >
              <Heart className="w-3.5 h-3.5" fill={c.likedByMe ? "currentColor" : "none"} />
              {c.likeCount > 0 ? <span className="tabular-nums">{c.likeCount}</span> : "Like"}
            </button>
            <button
              type="button"
              onClick={() => startReply(c)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
            >
              Reply
            </button>
          </div>
        </div>
      </div>
    );
  };

  const avatar = post.vendor.profileImage ? (
    <img src={post.vendor.profileImage} alt="" className="w-11 h-11 rounded-full object-cover border border-slate-100" />
  ) : (
    <div className="w-11 h-11 rounded-full bg-brand-lemon flex items-center justify-center font-black text-slate-900">
      {post.vendor.shopName.charAt(0).toUpperCase()}
    </div>
  );

  const imgs = post.images;
  const grid =
    imgs.length === 1 ? "grid-cols-1" : imgs.length === 2 ? "grid-cols-2" : "grid-cols-2";

  return (
    <article className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-5 shadow-sm">
      <header className="flex items-start gap-3">
        {shopHref ? <Link href={shopHref}>{avatar}</Link> : avatar}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {shopHref ? (
              <Link href={shopHref} className="font-bold text-slate-900 truncate hover:underline">
                {post.vendor.shopName}
              </Link>
            ) : (
              <span className="font-bold text-slate-900 truncate">{post.vendor.shopName}</span>
            )}
            <span className="text-xs text-slate-400 shrink-0">· {timeAgo(post.createdAt)}</span>
            {canFollow && (
              <button
                type="button"
                onClick={follow}
                disabled={followBusy}
                aria-pressed={following}
                className={`ml-auto shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all active:scale-95 ${
                  following
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {following ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {following ? "Following" : "Follow"}
              </button>
            )}
          </div>
          {placeLine(post) && (
            <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wide truncate">
              <MapPin className="w-3 h-3 text-brand-lemon shrink-0" />
              {placeLine(post)}
            </p>
          )}
        </div>
        {(isOwner || isAdmin) && (
          <button type="button" onClick={removePost} aria-label="Delete post" className="p-2 -m-1 rounded-full text-slate-300 hover:text-red-500 hover:bg-red-50">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </header>

      <p className="mt-3 text-[15px] leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
        {longText && !expanded ? `${post.text.slice(0, 280).trimEnd()}… ` : post.text}
        {longText && (
          <button type="button" onClick={() => setExpanded(!expanded)} className="text-slate-500 font-semibold hover:underline">
            {expanded ? " Show less" : "Read more"}
          </button>
        )}
      </p>

      {imgs.length > 0 && (
        <div className={`mt-3 grid ${grid} gap-1.5 rounded-2xl overflow-hidden`}>
          {imgs.map((src, i) => (
            <a key={src + i} href={src} target="_blank" rel="noreferrer" className={`block bg-slate-100 ${imgs.length === 3 && i === 0 ? "row-span-2" : ""}`}>
              <img
                src={src}
                alt=""
                loading="lazy"
                className={`w-full object-cover ${imgs.length === 1 ? "max-h-[420px]" : imgs.length === 3 && i === 0 ? "h-full min-h-[200px]" : "h-40 sm:h-48"}`}
              />
            </a>
          ))}
        </div>
      )}

      <footer className="mt-3 flex items-center gap-1 text-slate-500">
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          className={`group inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full transition-colors ${liked ? "text-rose-500" : "hover:text-rose-500"}`}
        >
          <span className="p-1.5 rounded-full group-hover:bg-rose-50 transition-colors">
            <Heart
              className={`w-[18px] h-[18px] transition-transform duration-300 ${pop ? "scale-125" : "scale-100"}`}
              fill={liked ? "currentColor" : "none"}
            />
          </span>
          <span className="text-sm font-semibold tabular-nums">{likeCount > 0 ? likeCount : ""}</span>
        </button>

        <button
          type="button"
          onClick={openComments}
          className="group inline-flex items-center gap-1.5 px-2 py-1.5 rounded-full hover:text-sky-600 transition-colors"
        >
          <span className="p-1.5 rounded-full group-hover:bg-sky-50 transition-colors">
            <MessageCircle className="w-[18px] h-[18px]" />
          </span>
          <span className="text-sm font-semibold tabular-nums">{commentCount > 0 ? commentCount : ""}</span>
        </button>

        {shopHref && (
          <Link
            href={shopHref}
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 text-brand-lemon text-[11px] font-black uppercase tracking-widest hover:bg-black"
          >
            <Store className="w-3.5 h-3.5" />
            Visit shop
          </Link>
        )}
      </footer>

      {showComments && (
        <div className="mt-3 pt-3 border-t border-slate-100 space-y-3">
          {comments === null ? (
            <p className="text-sm text-slate-400">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-slate-400">No comments yet. Be the first.</p>
          ) : (
            comments
              .filter((c) => !c.parentId)
              .map((top) => (
                <div key={top._id} className="space-y-2">
                  {renderComment(top, false)}
                  {comments
                    .filter((r) => r.parentId === top._id)
                    .map((r) => (
                      <div key={r._id} className="pl-10">
                        {renderComment(r, true)}
                      </div>
                    ))}
                </div>
              ))
          )}

          {replyTo && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-sky-50 text-xs text-sky-800">
              <span className="truncate">
                Replying to <strong>{replyTo.name}</strong>
              </span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="p-1 text-sky-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={draftRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={replyTo ? `Reply to ${replyTo.name}…` : "Write a comment…"}
              rows={1}
              maxLength={1000}
              className="flex-1 resize-none px-4 py-2.5 bg-slate-50 border border-slate-100 rounded-2xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            <button
              type="button"
              onClick={sendComment}
              disabled={!draft.trim() || sending}
              className="px-4 py-2.5 rounded-full bg-slate-900 text-white text-xs font-black uppercase tracking-widest disabled:opacity-40"
            >
              {sending ? "…" : "Send"}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
