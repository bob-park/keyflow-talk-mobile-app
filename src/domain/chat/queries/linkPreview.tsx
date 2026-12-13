import { useQuery } from '@tanstack/react-query';

import { getLinkPreview } from '@/domain/chat/apis/linkPreview';
import type { LinkPreview } from '@/utils/linkPreview';

/**
 * The linked page's preview, or `null` when it has none. Asked once per link for as long as the app runs: a page
 * that had no preview is not asked again, and nothing is saved to disk.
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
