import { hostOf, isPublicHost } from './links.ts';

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

/** Index of the `>` that closes the tag whose attributes start at `from`, skipping any inside a quoted value. */
function tagEnd(html: string, from: number): number {
  let quote: string | null = null;
  for (let i = from; i < html.length; i++) {
    const c = html[i];
    if (quote === null && c === '>') return i;
    if (quote === null && (c === '"' || c === "'")) quote = c;
    else if (quote === c) quote = null;
  }
  return html.length;
}

const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c);

/** The attributes in `html[start, end)` as `[lowercase name, raw value]`; values may be quoted either way or bare. */
function attributes(html: string, start: number, end: number): [string, string][] {
  const out: [string, string][] = [];
  let i = start;
  for (;;) {
    while (i < end && (html[i] === '/' || isSpace(html[i]))) i++;
    if (i >= end) return out;
    let j = i;
    while (j < end && html[j] !== '=' && !isSpace(html[j])) j++;
    const name = html.slice(i, j).toLowerCase();
    for (i = j; i < end && isSpace(html[i]);) i++;
    let value = '';
    if (i < end && html[i] === '=') {
      for (i++; i < end && isSpace(html[i]);) i++;
      const q = html[i];
      if (i < end && (q === '"' || q === "'")) {
        const close = html.indexOf(q, i + 1);
        const stop = close < 0 || close > end ? end : close;
        value = html.slice(i + 1, stop);
        i = stop + 1;
      } else {
        for (j = i; j < end && !isSpace(html[j]);) j++;
        value = html.slice(i, j);
        i = j;
      }
    }
    out.push([name, value]);
  }
}

/**
 * The preview a page's `<head>` describes, or `null` without a usable title. `finalUrl` resolves a relative image
 * and names the site when the page doesn't. Stops at `<body>`.
 */
export function parsePreview(html: string, finalUrl: string): LinkPreview | null {
  // First value wins for each meta key.
  const meta = new Map<string, string>();
  let titleTag: string | null = null;
  // Walks by index: Hermes may copy on every `slice`, so the rest of the page is never sliced off per tag.
  const tagName = /[a-z0-9]*/iy;
  const titleClose = /<\/title/gi;
  for (let i = html.indexOf('<'); i >= 0;) {
    tagName.lastIndex = i + 1;
    const nameEnd = i + 1 + tagName.exec(html)![0].length;
    const lower = html.slice(i + 1, nameEnd).toLowerCase();
    let pos = nameEnd;
    if (lower === 'meta') {
      pos = tagEnd(html, nameEnd);
      const attrs = attributes(html, nameEnd, pos);
      const get = (key: string) => attrs.find(([n]) => n === key)?.[1];
      const key = get('property') ?? get('name');
      const content = get('content');
      if (key !== undefined && content !== undefined && !meta.has(key.toLowerCase())) {
        meta.set(key.toLowerCase(), content);
      }
    } else if (lower === 'title' && titleTag === null) {
      const bodyStart = tagEnd(html, nameEnd) + 1;
      titleClose.lastIndex = bodyStart;
      const close = bodyStart > html.length ? null : titleClose.exec(html);
      titleTag = html.slice(bodyStart, close ? close.index : html.length);
      pos = close ? close.index : html.length;
    } else if (lower === 'body') {
      break;
    }
    i = html.indexOf('<', pos);
  }

  const pick = (keys: string[], max: number) =>
    keys.reduce<string | null>((found, k) => found ?? clean(meta.get(k) ?? '', max), null);
  const title = pick(['og:title', 'twitter:title'], TITLE_MAX) ?? clean(titleTag ?? '', TITLE_MAX);
  // U+FFFD: the page is in another charset (EUC-KR, Shift_JIS) that we decoded as UTF-8
  if (!title || title.includes('\uFFFD')) return null;
  return {
    url: finalUrl,
    title,
    description: pick(['og:description', 'twitter:description', 'description'], DESCRIPTION_MAX),
    imageUrl: resolveImage(pick(['og:image', 'twitter:image'], Infinity), finalUrl),
    siteName: pick(['og:site_name'], TITLE_MAX) ?? hostOf(finalUrl),
  };
}

/** `value` resolved against `base`, kept only when it is `http(s)` on a public host. */
function resolveImage(value: string | null, base: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return (url.protocol === 'http:' || url.protocol === 'https:') && isPublicHost(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}
