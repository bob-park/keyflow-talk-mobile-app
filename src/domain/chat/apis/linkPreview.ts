import { type LinkPreview, parsePreview } from '@/utils/linkPreview';
import { isHttpUrl, isPublicHost } from '@/utils/links';
import { readHead } from '@/utils/readHead';

const TIMEOUT_MS = 5000;
const MAX_BYTES = 512 * 1024;

/**
 * The preview a linked page's `<head>` gives (DESK `link_preview.rs` `fetch_preview`), or `null` when the page has
 * none: not HTML, not ok, no title, or a host on the phone's own network (never asked, so viewing a message can't make
 * the phone reach a LAN/intranet host or raise iOS's Local Network prompt). Throws when the page couldn't be reached
 * (offline, DNS, TLS, or the 5 s timeout) so the caller can ask again later instead of remembering "no preview".
 * Redirects are followed by the native layer, which does not let us cap them at 5 like DESK; the 5 s timeout bounds them.
 * shortcut: a redirect to a private host is still followed, block it natively if previews move to a native module.
 */
export async function getLinkPreview(url: string): Promise<LinkPreview | null> {
  if (!isHttpUrl(url) || !isPublicHost(new URL(url).hostname)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Plain `fetch`, not the shared `api`: a third-party page must never get our token or cookies.
    const res = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: controller.signal });
    if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return null;
    // expo/fetch (the global fetch in Expo) streams `res.body`; RN's whatwg-fetch (EXPO_PUBLIC_USE_RN_FETCH) has none.
    const head = res.body ? await readHead(res.body, MAX_BYTES) : (await res.text()).slice(0, MAX_BYTES);
    return parsePreview(head, res.url || url);
  } finally {
    clearTimeout(timer);
    // Stops native from buffering a body we returned early on (a big mp4/zip); a no-op once the body is read.
    controller.abort();
  }
}
