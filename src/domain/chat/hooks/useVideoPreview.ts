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
  const [result, setResult] = useState<{ id: string; preview: VideoPreview } | null>(null);

  const url = a.status === 'COMPLETED' ? a.downloadUrl : null;

  // useEffect
  useEffect(() => {
    if (!url || cache.has(a.id)) return;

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
      if (!alive) return;
      dispose();
      // A failure isn't kept: the next mount retries, with a fresh URL if this one had expired.
      if (!preview.failed) cache.set(a.id, preview);
      setResult({ id: a.id, preview });
    }
    player.replaceAsync({ uri: url }).catch(() => finish(FAILED));

    return () => {
      if (alive) dispose();
    };
    // The URL renews every fetch; only a new attachment, or its first URL, needs a new preview.
  }, [a.id, !!url]);

  return cache.get(a.id) ?? (result?.id === a.id ? result.preview : EMPTY);
}
