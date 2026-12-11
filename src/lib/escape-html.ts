/**
 * Escape a value for safe interpolation into an HTML string
 * (e.g. SweetAlert2 `html:` templates or `innerHTML`).
 */
export function escapeHtml(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Return `raw` only if it is a same-site relative path (e.g. "/dashboard?x=1").
 * Rejects protocol-relative ("//evil.com"), backslash tricks ("/\\evil.com"),
 * and anything with a scheme ("javascript:", "https:"). Returns null otherwise.
 */
export function safeInternalPath(raw: string | null | undefined): string | null {
    if (typeof raw !== 'string') return null;
    const value = raw.trim();
    if (!value.startsWith('/')) return null;
    if (value.startsWith('//') || value.startsWith('/\\')) return null;
    if (value.includes('\\')) return null;
    // Reject control characters (browsers strip tabs/newlines, enabling "/\t/evil.com").
    if (/[\u0000-\u001F\u007F]/.test(value)) return null;
    // A leading single "/" already rules out "scheme:" URLs; also verify the
    // browser resolves it to the same origin as a final guard.
    if (typeof window !== 'undefined') {
        try {
            const resolved = new URL(value, window.location.origin);
            if (resolved.origin !== window.location.origin) return null;
        } catch {
            return null;
        }
    }
    return value;
}
