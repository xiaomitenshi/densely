import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetches a public image on the server. Guards against SSRF: http(s) only,
 * every hop's host must resolve to public addresses (no loopback, private,
 * link-local, CGNAT or metadata ranges), at most 3 redirects, 8s timeout,
 * 2 MB cap, and the response must be an image.
 */
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

function privateIp(ip: string) {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

async function publicHost(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) return false;
  if (isIP(host)) return !privateIp(host);
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !privateIp(a.address));
  } catch {
    return false;
  }
}

export type FetchedImage = { ok: true; bytes: Uint8Array; type: string } | { ok: false; status: number };

export async function fetchPublicImage(raw: string): Promise<FetchedImage> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, status: 400 };
  }
  const signal = AbortSignal.timeout(8000);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await publicHost(url))) return { ok: false, status: 403 };
    let res: Response;
    try {
      res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept: "image/*" } });
    } catch {
      return { ok: false, status: 502 };
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) return { ok: false, status: 502 };
      url = new URL(next, url);
      continue;
    }
    if (!res.ok || !res.body) return { ok: false, status: 502 };
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!type.startsWith("image/")) return { ok: false, status: 415 };
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.byteLength;
    }
    return { ok: true, bytes, type };
  }
  return { ok: false, status: 508 };
}
