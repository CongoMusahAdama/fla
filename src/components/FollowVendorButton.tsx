"use client";

import { useEffect, useState, type ReactNode } from "react";
import Swal from "sweetalert2";
import { Check, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { FOLLOW_EVENT, FollowChange, isFollowingVendor, toggleFollowVendor } from "@/lib/community";
import { enableGuestBell, enablePushNotifications, pushPermission } from "@/lib/notifications";

type Props = {
  vendorId: string;
  shopName?: string;
  /** Classes for the "Follow" and "Following" looks. */
  followClassName: string;
  followingClassName: string;
  /** Shown instead when this is the viewer's own shop, which they cannot follow. */
  ownShop?: ReactNode;
};

/** Offer phone notifications once after a follow, if they're not decided yet. */
async function offerPhoneNotifications(shopName: string, token: string | null) {
  if (pushPermission() !== "default") return;
  const res = await Swal.fire({
    title: "Get notified?",
    text: `We'll let you know when ${shopName} posts something new.`,
    showCancelButton: true,
    confirmButtonText: "Turn on",
    cancelButtonText: "Not now",
    confirmButtonColor: "#0f172a",
    didOpen: (popup) => {
      popup.style.borderRadius = "28px";
    },
  });
  if (!res.isConfirmed) return;
  const result = await enablePushNotifications(token).catch(() => "unavailable" as const);
  if (result === "needs-install") {
    Swal.fire({
      icon: "info",
      title: "Install the app first",
      text: "On iPhone, add Flamingo to your Home Screen and open it from there. You'll still see updates under the bell.",
      confirmButtonColor: "#0f172a",
    });
  }
}

/** Follow or unfollow a shop. Works for guests too (remembered by this phone). */
export function FollowVendorButton({ vendorId, shopName, followClassName, followingClassName, ownShop = null }: Props) {
  const { user, token } = useAuth();
  const myId = String(user?.id || user?._id || user?.userId || "");
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!vendorId) return;
    let live = true;
    setFollowing(null);
    isFollowingVendor(vendorId, token).then((f) => live && setFollowing(f));
    return () => {
      live = false;
    };
  }, [vendorId, token]);

  // Every Follow button for the same shop shows the same state.
  useEffect(() => {
    const sync = (e: Event) => {
      const d = (e as CustomEvent<FollowChange>).detail;
      if (d?.vendorId === vendorId) setFollowing(d.following);
    };
    window.addEventListener(FOLLOW_EVENT, sync);
    return () => window.removeEventListener(FOLLOW_EVENT, sync);
  }, [vendorId]);

  if (!vendorId) return null;
  if (myId && myId === vendorId) return <>{ownShop}</>;

  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy || following === null) return;
    const next = !following;
    setBusy(true);
    setFollowing(next);
    try {
      const res = await toggleFollowVendor(vendorId, token);
      setFollowing(res.following);
      window.dispatchEvent(new CustomEvent<FollowChange>(FOLLOW_EVENT, { detail: { vendorId, following: res.following } }));
      if (res.following) {
        if (!token) enableGuestBell();
        offerPhoneNotifications(shopName || "this shop", token || null);
      }
    } catch (err) {
      setFollowing(!next);
      Swal.fire({ icon: "error", title: "Could not follow", text: err instanceof Error ? err.message : undefined, confirmButtonColor: "#0f172a" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || following === null}
      aria-pressed={!!following}
      className={`${following ? followingClassName : followClassName} disabled:opacity-60`}
    >
      {following ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
      {following ? "Following" : "Follow"}
    </button>
  );
}
