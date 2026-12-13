import { useQuery } from '@tanstack/react-query';

import { getLinkPreview } from '@/domain/chat/apis/linkPreview';
import type { LinkPreview } from '@/utils/linkPreview';

/**
 * The linked page's preview, or `null` when it has none or couldn't be reached. Asked once per link for as long as
 * the app runs: a page that had no preview is not asked again; one that couldn't be reached (an error) is asked again
 * the next time a card for it mounts. Nothing is saved to disk.
 */
export function useLinkPreview(url: string): { preview: LinkPreview | null; isLoading: boolean } {
  const { data, isLoading } = useQuery<LinkPreview | null>({
    queryKey: ['chat', 'linkPreview', url],
    queryFn: () => getLinkPreview(url),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });

  return { preview: data ?? null, isLoading };
}
