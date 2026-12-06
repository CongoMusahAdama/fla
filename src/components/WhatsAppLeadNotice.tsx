// Shown under the "WhatsApp vendor" button so buyers only reach out when
// they are serious, and are nudged to complete the purchase in person.
export function WhatsAppLeadNotice() {
  return (
    <div
      role="note"
      className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left"
    >
      <span aria-hidden="true" className="text-lg leading-none">⚠️</span>
      <p className="text-xs font-semibold leading-relaxed text-amber-900">
        All the information you need is available here. Please, if you don&apos;t want to buy,
        don&apos;t contact the vendor. We encourage you to meet the vendor in person to buy.
      </p>
    </div>
  );
}
