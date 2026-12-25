/**
 * After a login, users should land back where they started (e.g. /assistant).
 * Only same-site absolute paths are accepted – never full URLs, protocol
 * relative URLs ("//evil.example") or control characters – so a crafted
 * login link cannot turn the sign-in flow into an open redirect.
 */
export function safeReturnTo(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (!candidate || candidate.length > maxLength) return null;
  if (!candidate.startsWith("/") || candidate.startsWith("//") || candidate.startsWith("/\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(candidate)) return null;
  return candidate;
}
