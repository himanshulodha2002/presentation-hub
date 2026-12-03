import DOMPurify from "dompurify";

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HTTP_RE = /^https?:\/\//i;
const SAFE_HTTPS_RE = /^https:\/\//i;

export interface SanitizeUrlOptions {
  allowHttp?: boolean;
  allowMailto?: boolean;
  allowRelative?: boolean;
  allowDataImage?: boolean;
}

/**
 * Validates and normalizes a URL against an allowlist of safe schemes.
 * Returns null if the URL uses a dangerous scheme such as javascript: or data:text/html.
 */
export function sanitizeUrl(
  rawUrl: string | null | undefined,
  options: SanitizeUrlOptions = {}
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }

  // Strip ASCII control characters and surrounding whitespace that can obfuscate schemes
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) {
    return null;
  }

  const {
    allowHttp = true,
    allowMailto = false,
    allowRelative = false,
    allowDataImage = false,
  } = options;

  if (allowRelative && (cleaned.startsWith("/") || cleaned.startsWith("#"))) {
    if (!cleaned.startsWith("//")) {
      return cleaned;
    }
    return null;
  }

  if (allowDataImage && SAFE_DATA_IMAGE_RE.test(cleaned)) {
    return cleaned;
  }

  const schemeCheck = allowHttp ? SAFE_HTTP_RE : SAFE_HTTPS_RE;
  if (!schemeCheck.test(cleaned)) {
    return null;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" || (allowHttp && parsed.protocol === "http:")) {
      return parsed.toString();
    }
    if (allowMailto && parsed.protocol === "mailto:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Validates link URLs (allows https, http, mailto, or relative paths).
 */
export function sanitizeLinkUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) return null;

  if (/^mailto:[^\s<>"]+$/i.test(cleaned)) {
    return cleaned;
  }

  return sanitizeUrl(cleaned, {
    allowHttp: true,
    allowMailto: true,
    allowRelative: true,
  });
}

let domPurifyHookRegistered = false;

function ensureDomPurifyHooks(): void {
  if (domPurifyHookRegistered || typeof window === "undefined") {
    return;
  }
  domPurifyHookRegistered = true;

  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href");
      const safeHref = sanitizeLinkUrl(href);
      if (safeHref) {
        node.setAttribute("href", safeHref);
        node.setAttribute("rel", "noopener noreferrer");
      } else {
        node.removeAttribute("href");
      }
    }

    if (node.tagName === "IMG") {
      const src = node.getAttribute("src");
      const safeSrc = sanitizeUrl(src, {
        allowHttp: true,
        allowDataImage: true,
      });
      if (safeSrc) {
        node.setAttribute("src", safeSrc);
      } else {
        node.removeAttribute("src");
      }
    }
  });
}

/**
 * Sanitizes rich-text HTML rendered inside slide contentEditable blocks.
 */
export function sanitizeSlideHtml(dirtyHtml: string | null | undefined): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") {
    return "";
  }

  if (typeof window === "undefined") {
    return dirtyHtml.replace(/[<>]/g, (ch) => (ch === "<" ? "&lt;" : "&gt;"));
  }

  ensureDomPurifyHooks();

  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: [
      "b",
      "strong",
      "i",
      "em",
      "u",
      "s",
      "strike",
      "br",
      "p",
      "div",
      "span",
      "font",
      "a",
      "ul",
      "ol",
      "li",
      "table",
      "tbody",
      "thead",
      "tr",
      "td",
      "th",
      "hr",
      "img",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "code",
      "pre",
    ],
    ALLOWED_ATTR: [
      "href",
      "target",
      "rel",
      "src",
      "alt",
      "style",
      "class",
      "border",
      "color",
      "face",
      "size",
    ],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "svg", "math", "form"],
  });
}
