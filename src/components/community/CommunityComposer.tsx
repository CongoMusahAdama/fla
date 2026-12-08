"use client";

/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { ImagePlus, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { shrinkImageForUpload } from "@/lib/shrink-image";
import { COMMUNITY_MAX_IMAGES, CommunityPost, createCommunityPost } from "@/lib/community";

/** Vendor posting box: text is required, up to 4 photos are optional. */
export function CommunityComposer({ onPosted }: { onPosted: (post: CommunityPost) => void }) {
  const { token, user } = useAuth();
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addPhotos = async (files: FileList | null) => {
    if (!files || !token) return;
    const room = COMMUNITY_MAX_IMAGES - images.length;
    const picked = Array.from(files).slice(0, room);
    if (files.length > room) {
      Swal.fire({ icon: "info", title: `Up to ${COMMUNITY_MAX_IMAGES} photos`, confirmButtonColor: "#0f172a" });
    }
    const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";
    setUploading((n) => n + picked.length);
    for (const file of picked) {
      try {
        const form = new FormData();
        form.append("file", await shrinkImageForUpload(file));
        const res = await fetch(`${api}/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          credentials: "include",
          body: form,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.url) throw new Error(data?.message || "Upload failed");
        setImages((list) => [...list, data.url].slice(0, COMMUNITY_MAX_IMAGES));
      } catch (err: any) {
        Swal.fire({ icon: "error", title: "Photo not added", text: err?.message, confirmButtonColor: "#0f172a" });
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const post = async () => {
    if (!token || posting) return;
    if (!text.trim()) {
      Swal.fire({
        icon: "info",
        title: "Add some text",
        text: "You can post text alone or text with photos, but not photos alone.",
        confirmButtonColor: "#0f172a",
      });
      return;
    }
    setPosting(true);
    try {
      const created = await createCommunityPost(text.trim(), images, token);
      onPosted(created);
      setText("");
      setImages([]);
    } catch (err: any) {
      Swal.fire({ icon: "error", title: "Not posted", text: err?.message, confirmButtonColor: "#0f172a" });
    } finally {
      setPosting(false);
    }
  };

  const canPost = !!text.trim() && uploading === 0 && !posting;

  return (
    <div className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-5 shadow-sm">
      <div className="flex gap-3">
        {user?.profileImage ? (
          <img src={user.profileImage} alt="" className="w-11 h-11 rounded-full object-cover border border-slate-100 shrink-0" />
        ) : (
          <div className="w-11 h-11 rounded-full bg-brand-lemon flex items-center justify-center font-black text-slate-900 shrink-0">
            {(user?.shopName || user?.name || "V").charAt(0).toUpperCase()}
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Share an idea, tip or update with buyers and other vendors…"
          rows={3}
          maxLength={2000}
          className="flex-1 resize-none bg-transparent text-base leading-relaxed placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {(images.length > 0 || uploading > 0) && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {images.map((src, i) => (
            <div key={src} className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100">
              <img src={src} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setImages((list) => list.filter((_, j) => j !== i))}
                aria-label="Remove photo"
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {Array.from({ length: uploading }).map((_, i) => (
            <div key={`up-${i}`} className="aspect-square rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-3">
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={images.length + uploading >= COMMUNITY_MAX_IMAGES}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sky-600 hover:bg-sky-50 text-xs font-bold disabled:opacity-40"
        >
          <ImagePlus className="w-4 h-4" />
          Photos ({images.length}/{COMMUNITY_MAX_IMAGES})
        </button>
        <span className="ml-auto text-[11px] text-slate-400 tabular-nums">{text.length}/2000</span>
        <button
          type="button"
          onClick={post}
          disabled={!canPost}
          className="px-6 py-2.5 rounded-full bg-slate-900 text-brand-lemon text-xs font-black uppercase tracking-widest disabled:opacity-40"
        >
          {posting ? "Posting…" : "Post"}
        </button>
      </div>
    </div>
  );
}
