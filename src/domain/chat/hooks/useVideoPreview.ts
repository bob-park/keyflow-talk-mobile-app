import { useEffect, useState } from 'react';

import { createVideoPlayer } from 'expo-video';
import type { VideoThumbnail } from 'expo-video';

import type { Attachment } from '@/domain/chat/apis/chat.dto';

interface VideoPreview {
  thumbnail: VideoThumbnail | null;
  duration: number | null;
  failed: boolean;
}

const EMPTY: VideoPreview = { thumbnail: null, duration: null, failed: false };
const FAILED: VideoPreview = { thumbnail: null, duration: null, failed: true };

// 첫 장면은 첨부 id 로 한 번만 만든다: URL 은 조회마다 바뀌고, 목록이 줄을 재활용해도 다시 받지 않게.
// shortcut: never evicted; a room with hundreds of videos holds that many small thumbnails until the app restarts.
const cache = new Map<string, VideoPreview>();

/** A completed video's first frame and length, from a throwaway player on its `downloadUrl`. */
export default function useVideoPreview(a: Attachment): VideoPreview {
  // state
  const [result, setResult] = useState<{ id: string; url: string; preview: VideoPreview } | null>(null);

  const url = a.status === 'COMPLETED' ? a.downloadUrl : null;
  // After a failure the effect follows the URL itself, so a renewed one (the old may have expired) retries.
  const failedUrl = result?.id === a.id && result.preview.failed ? result.url : null;

  // useEffect
  useEffect(() => {
    if (!url || cache.has(a.id) || url === failedUrl) return;
    const src = url;

    let alive = true;
    const player = createVideoPlayer(null);
    player.muted = true;
    const subs = [
      player.addListener('sourceLoad', ({ duration }) => {
        player
          .generateThumbnailsAsync(0, { maxWidth: 480, maxHeight: 480 })
          .then(([thumbnail]) => finish(thumbnail ? { thumbnail, duration, failed: false } : FAILED))
          .catch(() => finish(FAILED));
      }),
      player.addListener('statusChange', ({ status }) => status === 'error' && finish(FAILED)),
    ];
    const dispose = () => {
      alive = false;
      subs.forEach((s) => s.remove());
      player.release();
    };
    function finish(preview: VideoPreview) {
      // Kept even after unmount: a finished frame is worth having. A failure isn't kept, so a new URL retries.
      if (!preview.failed) cache.set(a.id, preview);
      if (!alive) return;
      dispose();
      setResult({ id: a.id, url: src, preview });
    }
    player.replaceAsync({ uri: src }).catch(() => finish(FAILED));

    return () => {
      if (alive) dispose();
    };
    // The URL renews every fetch; while things go well only a new attachment, or its first URL, needs a new preview.
  }, [a.id, failedUrl ? url : !!url]);

  return cache.get(a.id) ?? (result?.id === a.id ? result.preview : EMPTY);
}
