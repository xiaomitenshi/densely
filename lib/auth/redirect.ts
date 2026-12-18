const HOME = "/app";

/**
 * A same-origin path for post-auth redirects.
 * Rejects protocol-relative URLs (`//evil.example`), backslashes, and anything
 * that would change host when resolved against a base URL.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return HOME;
  if (/[\u0000\r\n\\]/.test(raw)) return HOME;

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return HOME;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.startsWith("/\\")) return HOME;
  if (/[\u0000\r\n\\]/.test(decoded)) return HOME;

  let url: URL;
  try {
    url = new URL(raw, "http://internal.invalid");
  } catch {
    return HOME;
  }
  if (url.origin !== "http://internal.invalid" || url.username || url.password) return HOME;

  const path = `${url.pathname}${url.search}`;
  if (!path.startsWith("/") || path.startsWith("//")) return HOME;
  return path;
}
