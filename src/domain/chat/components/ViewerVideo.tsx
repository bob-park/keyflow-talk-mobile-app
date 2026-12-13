import { useEffect, useRef, useState } from 'react';

import { View, useWindowDimensions } from 'react-native';

import { VideoView, useVideoPlayer } from 'expo-video';

import type { Attachment } from '@/domain/chat/apis/chat.dto';
import VideoControls from '@/domain/chat/components/VideoControls';

import { useEvent, useEventListener } from 'expo';

interface ViewerVideoProps {
  attachment: Attachment;
  /** The page on screen; paging away pauses. */
  active: boolean;
  controlsVisible: boolean;
  onScrubbingChange: (scrubbing: boolean) => void;
}

/** One viewer page's video: starts paused, back to the first frame at the end, played with our own controls. */
export default function ViewerVideo({
  attachment,
  active,
  controlsVisible,
  onScrubbingChange,
}: Readonly<ViewerVideoProps>) {
  // ref
  const resumeAt = useRef<number | null>(null);

  // state
  // 서명 URL 은 조회마다 바뀌지만 재생 중엔 처음 URL 을 계속 쓴다: 바꾸면 처음부터 다시 불러온다. 만료로 실패하면 새 URL 로 이어 간다.
  const [source, setSource] = useState<string | null>(attachment.downloadUrl ?? null);

  // hooks
  const { width, height } = useWindowDimensions();
  const player = useVideoPlayer(source, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { currentTime } = useEvent(player, 'timeUpdate', {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEventListener(player, 'playToEnd', () => {
    player.pause();
    player.currentTime = 0;
  });
  useEventListener(player, 'sourceLoad', () => {
    if (resumeAt.current === null) return;
    player.currentTime = resumeAt.current;
    resumeAt.current = null;
  });

  // useEffect
  useEffect(() => {
    if (!active) player.pause();
  }, [active, player]);

  useEffect(() => {
    const latest = attachment.downloadUrl ?? null;
    if (status !== 'error' || !latest || latest === source) return;
    resumeAt.current = player.currentTime;
    setSource(latest);
  }, [status, attachment.downloadUrl, source, player]);

  // handle
  const handleSeek = (t: number) => {
    player.currentTime = Math.min(Math.max(t, 0), player.duration || 0);
  };

  return (
    <View style={{ width, height }}>
      <VideoView player={player} nativeControls={false} contentFit="contain" style={{ width, height }} />
      {controlsVisible && (
        <VideoControls
          playing={isPlaying}
          currentTime={currentTime}
          duration={player.duration}
          onToggle={() => (isPlaying ? player.pause() : player.play())}
          onSeek={handleSeek}
          onScrubbingChange={onScrubbingChange}
        />
      )}
    </View>
  );
}
