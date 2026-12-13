import { hostOf } from './links.ts';

/** What a linked page's `<head>` says about it. */
export interface LinkPreview {
  /** Where the request ended up after redirects. */
  url: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  siteName: string;
}

const TITLE_MAX = 200;
const DESCRIPTION_MAX = 300;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Named entities above and numeric ones; anything else stays as written. */
function decodeEntities(s: string): string {
  return s.replace(/&([^;&]{0,8});/g, (whole, name: string) => {
    if (Object.hasOwn(NAMED, name)) return NAMED[name];
    const num = /^#x([0-9a-f]+)$/i.exec(name)?.[1] ?? /^#(\d+)$/.exec(name)?.[1];
    if (num === undefined) return whole;
    const code = parseInt(num, name[1] === 'x' || name[1] === 'X' ? 16 : 10);
    return code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : whole;
  });
}

/** Decoded, trimmed and cut to `max` characters; `null` when nothing is left. */
function clean(value: string, max: number): string | null {
  const trimmed = decodeEntities(value).trim();
  return trimmed ? Array.from(trimmed).slice(0, max).join('') : null;
}

/** Index of the `>` that closes a tag, skipping any inside a quoted attribute value. */
function tagEnd(s: string): number {
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote === null && c === '>') return i;
    if (quote === null && (c === '"' || c === "'")) quote = c;
    else if (quote === c) quote = null;
  }
  return s.length;
}

/** A tag's attributes as `[lowercase name, raw value]`; values may be quoted either way or bare. */
function attributes(tag: string): [string, string][] {
  const out: [string, string][] = [];
  let s = tag;
  for (;;) {
    s = s.replace(/^[\s/]+/, '');
    if (!s) return out;
    const end = s.search(/[\s=]/);
    const name = (end < 0 ? s : s.slice(0, end)).toLowerCase();
    s = (end < 0 ? '' : s.slice(end)).trimStart();
    let value = '';
    if (s.startsWith('=')) {
      const rest = s.slice(1).trimStart();
      const q = rest[0];
      if (q === '"' || q === "'") {
        const body = rest.slice(1);
        const close = body.indexOf(q);
        value = close < 0 ? body : body.slice(0, close);
        s = close < 0 ? '' : body.slice(close + 1);
      } else {
        const close = rest.search(/\s/);
        value = close < 0 ? rest : rest.slice(0, close);
        s = close < 0 ? '' : rest.slice(close);
      }
    }
    out.push([name, value]);
  }
}

/**
 * The preview a page's `<head>` describes, or `null` without a title. `finalUrl` resolves a relative image and
 * names the site when the page doesn't. Stops at `<body>`.
 */
export function parsePreview(html: string, finalUrl: string): LinkPreview | null {
  // First value wins for each meta key.
  const meta = new Map<string, string>();
  let titleTag: string | null = null;
  let rest = html;
  for (let i = rest.indexOf('<'); i >= 0; i = rest.indexOf('<')) {
    rest = rest.slice(i + 1);
    const tagName = /^[a-z0-9]*/i.exec(rest)![0];
    const after = rest.slice(tagName.length);
    const lower = tagName.toLowerCase();
    if (lower === 'meta') {
      const end = tagEnd(after);
      const attrs = attributes(after.slice(0, end));
      const get = (key: string) => attrs.find(([n]) => n === key)?.[1];
      const key = get('property') ?? get('name');
      const content = get('content');
      if (key !== undefined && content !== undefined && !meta.has(key.toLowerCase())) {
        meta.set(key.toLowerCase(), content);
      }
      rest = after.slice(end);
    } else if (lower === 'title' && titleTag === null) {
      const body = after.slice(tagEnd(after) + 1);
      const close = body.search(/<\/title/i);
      titleTag = close < 0 ? body : body.slice(0, close);
      rest = close < 0 ? '' : body.slice(close);
    } else if (lower === 'body') {
      break;
    }
  }

  const pick = (keys: string[], max: number) =>
    keys.reduce<string | null>((found, k) => found ?? clean(meta.get(k) ?? '', max), null);
  const title = pick(['og:title', 'twitter:title'], TITLE_MAX) ?? clean(titleTag ?? '', TITLE_MAX);
  if (!title) return null;
  return {
    url: finalUrl,
    title,
    description: pick(['og:description', 'twitter:description', 'description'], DESCRIPTION_MAX),
    imageUrl: resolveImage(pick(['og:image', 'twitter:image'], Infinity), finalUrl),
    siteName: pick(['og:site_name'], TITLE_MAX) ?? hostOf(finalUrl),
  };
}

/** `value` resolved against `base`, kept only when it is `http(s)`. */
function resolveImage(value: string | null, base: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
