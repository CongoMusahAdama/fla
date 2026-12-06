"use client";

import React, { useState } from "react";
import Swal from "sweetalert2";
import { useAuth } from "@/context/AuthContext";
import { openVendorWhatsappLead } from "@/lib/whatsapp-clicks";
import { WhatsAppIcon } from "@/components/WhatsAppButton";

type WhatsAppLeadButtonProps = {
  productId: string;
  label?: string;
  className?: string;
  onUnavailable?: () => void;
};

export function WhatsAppLeadButton({
  productId,
  label = "Buy now",
  className = "",
  onUnavailable,
}: WhatsAppLeadButtonProps) {
  const { token, user } = useAuth();
  const [opening, setOpening] = useState(false);

  const open = async () => {
    if (opening || !productId) return;
    let buyerPhone = user?.phone?.trim() || "";
    if (!buyerPhone) {
      const ask = await Swal.fire({
        title: "Your WhatsApp number",
        input: "tel",
        inputPlaceholder: "024XXXXXXX",
        inputAttributes: { inputmode: "numeric", autocomplete: "tel", maxlength: "13" },
        showCancelButton: true,
        confirmButtonText: "Continue",
        confirmButtonColor: "#0f172a",
        didOpen: (popup) => {
          // Rounded corners, like the WhatsApp icon.
          popup.style.borderRadius = "28px";
          popup.querySelectorAll<HTMLElement>(".swal2-confirm, .swal2-cancel").forEach((btn) => {
            btn.style.borderRadius = "9999px";
          });
          const input = Swal.getInput();
          if (!input) return;
          input.style.borderRadius = "18px";
          input.style.transition = "border-color .2s, box-shadow .2s, transform .15s";
          let wasComplete = false;
          input.addEventListener("input", () => {
            const complete = input.value.replace(/\D/g, "").length >= 10;
            // A light green glow and a small bounce once the number is complete.
            input.style.borderColor = complete ? "#25D366" : "";
            input.style.boxShadow = complete ? "0 0 0 4px rgba(37, 211, 102, 0.25)" : "";
            if (complete && !wasComplete) {
              input.style.transform = "scale(1.03)";
              setTimeout(() => (input.style.transform = ""), 150);
              navigator.vibrate?.(30);
            }
            wasComplete = complete;
          });
        },
        inputValidator: (value) => {
          const digits = String(value || "").replace(/\D/g, "");
          if (digits.length < 10) return "Enter a WhatsApp number";
          return undefined;
        },
      });
      if (!ask.isConfirmed) return;
      buyerPhone = String(ask.value || "").trim();
    }
    setOpening(true);
    try {
      const result = await openVendorWhatsappLead(productId, token, buyerPhone);
      if (!result.available || !result.url) {
        onUnavailable?.();
        Swal.fire({
          icon: "info",
          title: "WhatsApp unavailable",
          text: result.message || "This vendor has no clicks left.",
          confirmButtonColor: "#0f172a",
        });
        return;
      }
      if (result.whatsappLeadAvailable === false) onUnavailable?.();
      window.location.href = result.url;
    } catch (err: any) {
      Swal.fire({
        icon: "error",
        title: "Could not open WhatsApp",
        text: err?.message || "Try again in a moment.",
        confirmButtonColor: "#0f172a",
      });
    } finally {
      setOpening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void open();
      }}
      disabled={opening}
      className={`inline-flex items-center justify-center gap-2 font-black uppercase tracking-widest text-white bg-[#25D366] hover:bg-[#20BD5A] transition-all active:scale-[0.98] disabled:opacity-60 ${className}`}
    >
      <WhatsAppIcon className="w-4 h-4" />
      {opening ? "Opening…" : label}
    </button>
  );
}
