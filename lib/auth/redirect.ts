/**
 * A same-origin path for post-auth redirects.
 * Rejects protocol-relative URLs (`//evil.example`), backslashes, and anything
 * that would change host when resolved against a base URL.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (/[\u0000\r\n\\]/.test(raw)) return "/";

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return "/";
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.startsWith("/\\")) return "/";
  if (/[\u0000\r\n\\]/.test(decoded)) return "/";

  let url: URL;
  try {
    url = new URL(raw, "http://internal.invalid");
  } catch {
    return "/";
  }
  if (url.origin !== "http://internal.invalid" || url.username || url.password) return "/";

  const path = `${url.pathname}${url.search}`;
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}
