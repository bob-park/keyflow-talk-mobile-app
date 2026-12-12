export interface TextPart {
  kind: 'text' | 'link';
  value: string;
}

const URL_PATTERN = /https?:\/\/[^\s<>]+/g;
const TRAILING = new Set(['.', ',', '!', '?', ';', ':', "'", '"']);

/** Only `http:` and `https:` URLs may be linked or handed to the OS. */
export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

/** Drops sentence punctuation and unmatched `)` from the end of a matched URL. */
function trimUrl(url: string): string {
  let end = url.length;
  for (;;) {
    const last = url[end - 1];
    const head = url.slice(0, end);
    if (TRAILING.has(last) || (last === ')' && count(head, '(') < count(head, ')'))) end -= 1;
    else return head;
  }
}

/** Message text as text and `http(s)` link parts, in order; the parts join back to `text`. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    if (!isHttpUrl(url)) continue;
    if (match.index > from) parts.push({ kind: 'text', value: text.slice(from, match.index) });
    parts.push({ kind: 'link', value: url });
    from = match.index + url.length;
  }
  if (from < text.length || parts.length === 0) parts.push({ kind: 'text', value: text.slice(from) });
  return parts;
}

/** The first `http(s)` link in a message's text: the one that gets a preview card. */
export function firstLink(text: string): string | null {
  return splitLinks(text).find((p) => p.kind === 'link')?.value ?? null;
}

/**
 * `metadata` with `link` set to the text's first link, or without one when the text has none. Every other key is
 * kept. `null` only when there was no metadata and there is no link.
 */
export function withLink<M extends Record<string, unknown>>(
  metadata: M | null | undefined,
  contents: string,
): (M & { link?: string }) | null {
  const link = firstLink(contents);
  if (!metadata && !link) return null;
  const next: Record<string, unknown> = { ...metadata };
  if (link) next.link = link;
  else delete next.link;
  return next as M & { link?: string };
}

/**
 * The link that gets the preview card. `metadata.link` only while the text still has it: a client that resends
 * metadata unchanged on edit leaves a stale one behind. Otherwise the text's first link.
 */
export function previewLink(metadata: unknown, contents: string): string | null {
  const link = (metadata as { link?: unknown } | null)?.link;
  const inText = splitLinks(contents).some((p) => p.kind === 'link' && p.value === link);
  return typeof link === 'string' && isHttpUrl(link) && inText ? link : firstLink(contents);
}

/** The URL's host without a leading `www.`; the input itself when it doesn't parse. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** The site's first character, uppercased: stands in for a preview image. */
export function siteInitial(url: string): string {
  return hostOf(url).charAt(0).toUpperCase() || '?';
}
