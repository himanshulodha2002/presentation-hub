import dns from "node:dns/promises";
import net from "node:net";

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 15000;

/**
 * Checks whether an IPv4 address falls inside private, loopback, link-local,
 * carrier-grade NAT, or reserved address ranges.
 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // Multicast & reserved (224.0.0.0/4, 240.0.0.0/4)

  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address is private, loopback, or reserved.
 */
export function isPrivateOrReservedIP(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const ipVersion = net.isIP(normalized);

  if (ipVersion === 4) {
    return isPrivateIPv4(normalized);
  }

  if (ipVersion === 6) {
    if (normalized === "::" || normalized === "::1") {
      return true;
    }

    // Handle IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1)
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice("::ffff:".length);
      if (net.isIP(mapped) === 4) {
        return isPrivateIPv4(mapped);
      }
      return true;
    }

    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const firstHextet = normalized.split(":")[0];
    if (firstHextet) {
      const val = parseInt(firstHextet, 16);
      if (!Number.isNaN(val)) {
        if ((val & 0xfe00) === 0xfc00) return true;
        if ((val & 0xffc0) === 0xfe80) return true;
        if ((val & 0xff00) === 0xff00) return true;
      }
    }

    return false;
  }

  return true;
}

/**
 * Validates an external HTTPS URL and verifies its resolved DNS addresses are public.
 */
export async function validateExternalFetchUrl(
  rawUrl: string
): Promise<{ valid: true; url: URL } | { valid: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, error: "Invalid URL format" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS URLs are permitted" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "URL credentials are not permitted" };
  }

  if (parsed.port && parsed.port !== "443") {
    return { valid: false, error: "Non-standard ports are not permitted" };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    return { valid: false, error: "Internal hostnames are not permitted" };
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIP(hostname)) {
      return { valid: false, error: "Private or reserved IP addresses are not permitted" };
    }
    return { valid: true, url: parsed };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { valid: false, error: "Could not resolve hostname" };
    }
    for (const record of records) {
      if (isPrivateOrReservedIP(record.address)) {
        return { valid: false, error: "Hostname resolves to a private or reserved IP" };
      }
    }
  } catch {
    return { valid: false, error: "DNS resolution failed for hostname" };
  }

  return { valid: true, url: parsed };
}

/**
 * Fetches an external image safely with SSRF checks on every redirect hop and size limits.
 */
export async function fetchExternalImageSafely(
  rawUrl: string,
  maxBytes: number = 10 * 1024 * 1024
): Promise<{ ok: true; blob: Blob } | { ok: false; error: string }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validation = await validateExternalFetchUrl(currentUrl);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(validation.url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeoutId);
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to fetch external resource",
      };
    }
    clearTimeout(timeoutId);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return { ok: false, error: "Redirect response missing location header" };
      }
      currentUrl = new URL(location, validation.url).toString();
      continue;
    }

    if (!response.ok) {
      return {
        ok: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = Number(contentLengthHeader);
      if (!Number.isNaN(declaredSize) && declaredSize > maxBytes) {
        return { ok: false, error: "Remote image exceeds maximum allowed size" };
      }
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      return { ok: false, error: "Remote image exceeds maximum allowed size" };
    }

    const contentType = response.headers.get("content-type")?.split(";")[0].trim() || "application/octet-stream";
    return {
      ok: true,
      blob: new Blob([buffer], { type: contentType }),
    };
  }

  return { ok: false, error: "Too many redirects while fetching image" };
}

/**
 * Inspects file magic bytes for common raster image formats.
 */
export function matchesImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;

  switch (mimeType) {
    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/jpeg":
    case "image/jpg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/gif":
      return (
        bytes[0] === 0x47 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x38
      );
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    default:
      return false;
  }
}

/**
 * Validates that an uploaded SVG contains no active scripting vectors.
 */
export function isSafeSvgContent(svgText: string): boolean {
  const trimmed = svgText.trim();
  if (!/^<(?:svg|\?xml)\b/i.test(trimmed) || !/<svg\b/i.test(trimmed)) {
    return false;
  }

  const dangerousPatterns = [
    /<script\b/i,
    /<foreignobject\b/i,
    /<iframe\b/i,
    /<object\b/i,
    /<embed\b/i,
    /\bon[a-z]+\s*=/i,
    /javascript\s*:/i,
    /vbscript\s*:/i,
    /data\s*:\s*text\/html/i,
  ];

  return !dangerousPatterns.some((pattern) => pattern.test(trimmed));
}

/**
 * Validates and normalizes presentation IDs used in API routes and headers.
 */
export function sanitizePresentationId(id: string | undefined | null): string | null {
  if (!id || typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Strips server-only payment/webhook secret fields before serializing a User to Client Components.
 */
export function sanitizeUserForClient<
  T extends { lemonSqueezyApiKey?: string | null; webhookSecret?: string | null }
>(user: T): T {
  return {
    ...user,
    lemonSqueezyApiKey: null,
    webhookSecret: null,
  };
}
