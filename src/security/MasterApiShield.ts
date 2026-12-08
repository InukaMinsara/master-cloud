/**
 * src/security/MasterApiShield.ts
 * -----------------------------------------------------------------------------
 * Browser Component 3: MASTER API & CONTENT SHIELD
 *  - URL & protocol sanitization (blocks javascript:, vbscript:, data:text/html)
 *  - Strict HTML & SVG sanitization (strips script/foreignObject/event handlers)
 *  - Escaped XML/HTML formatting for Docs/Slides/Sheets/Forms/Maps/Whiteboard exports
 *  - Volatile in-memory local capability token negotiation (never stored in localStorage)
 * -----------------------------------------------------------------------------
 */

let cachedCapabilityToken: string | null = null;
let capabilityPromise: Promise<string | null> | null = null;

export function escapeHtml(raw: unknown): string {
  const s = String(raw ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeExternalUrl(
  rawUrl: unknown,
  opts: { allowMailto?: boolean; allowBlob?: boolean; allowDataImage?: boolean } = {}
): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed;

  const lower = trimmed.toLowerCase().replace(/[\u0000-\u001f\s]+/g, '');
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:image/svg')
  ) {
    return '#';
  }
  if (opts.allowBlob && lower.startsWith('blob:')) return trimmed;
  if (opts.allowMailto && lower.startsWith('mailto:')) return trimmed;
  if (opts.allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Allow plain host fallback only if caller explicitly wants auto-https
  }
  return '#';
}

export function sanitizeRichHtml(dirtyHtml: string): string {
  const raw = String(dirtyHtml ?? '');
  if (!raw.trim()) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(raw, 'text/html');
      const blockedTags = ['script', 'iframe', 'object', 'embed', 'applet', 'link', 'meta', 'base', 'form'];
      for (const tag of blockedTags) {
        doc.querySelectorAll(tag).forEach((el) => el.remove());
      }
      const all = doc.body.querySelectorAll('*');
      all.forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value || '';
          if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'poster') {
            const safe = sanitizeExternalUrl(val, { allowMailto: true, allowBlob: true, allowDataImage: true });
            if (safe === '#' && !val.trim().startsWith('#')) {
              el.removeAttribute(attr.name);
            } else {
              el.setAttribute(attr.name, safe);
            }
          }
          if (name === 'style' && /(expression\s*\(|javascript:|behavior\s*:)/i.test(val)) {
            el.removeAttribute(attr.name);
          }
        }
      });
      return doc.body.innerHTML;
    } catch {
      // Fallback below
    }
  }

  return raw
    .replace(/<\s*script[^>]*>[\s\S]*?<\/\s*script\s*>/gi, '')
    .replace(/<\s*(iframe|object|embed|applet|base|meta)[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:');
}

export function sanitizeSvg(dirtySvg: string): string {
  const raw = String(dirtySvg ?? '');
  if (!raw.trim()) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
      if (doc.querySelector('parsererror')) {
        return escapeHtml(raw);
      }
      for (const bad of ['script', 'foreignObject', 'iframe', 'object', 'embed', 'animate', 'set']) {
        doc.querySelectorAll(bad).forEach((el) => el.remove());
      }
      doc.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const n = attr.name.toLowerCase();
          if (n.startsWith('on') || /javascript:/i.test(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
      });
      return new XMLSerializer().serializeToString(doc.documentElement);
    } catch {
      return escapeHtml(raw);
    }
  }

  return raw
    .replace(/<\s*script[^>]*>[\s\S]*?<\/\s*script\s*>/gi, '')
    .replace(/<\s*foreignObject[^>]*>[\s\S]*?<\/\s*foreignObject\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:');
}

export function sanitizeCssColorOrFont(val: unknown, fallback = 'inherit'): string {
  const s = String(val ?? '').trim();
  if (!s || /[;{}()<>\\]/.test(s) || /expression|javascript|url\s*\(/i.test(s)) {
    return fallback;
  }
  return s.slice(0, 64);
}

export function sanitizeSpreadsheetFormulaExport(cell: unknown): string {
  const str = String(cell ?? '');
  // Neutralize Excel/CSV DDE formula injection when exported externally
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function getLoopbackCapabilityToken(): Promise<string | null> {
  if (cachedCapabilityToken) return cachedCapabilityToken;
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
    return null;
  }
  if (!capabilityPromise) {
    capabilityPromise = fetch('/api/security/capability', {
      method: 'GET',
      headers: { 'X-Requested-With': 'MasterCloud' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.capabilityToken) {
          cachedCapabilityToken = String(data.capabilityToken);
          return cachedCapabilityToken;
        }
        return null;
      })
      .catch(() => null);
  }
  return capabilityPromise;
}

export async function getProtectedApiHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'MasterCloud',
    ...extra,
  };
  const cap = await getLoopbackCapabilityToken();
  if (cap) {
    headers['X-MC-Capability'] = cap;
  }
  return headers;
}
