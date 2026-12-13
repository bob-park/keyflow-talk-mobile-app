import { useEffect, useRef, useState } from 'react';

import { AccessibilityInfo, View, useWindowDimensions } from 'react-native';
import type { TapGesture } from 'react-native-gesture-handler';

import { VideoView, useVideoPlayer } from 'expo-video';

import type { Attachment } from '@/domain/chat/apis/chat.dto';
import VideoControls from '@/domain/chat/components/VideoControls';

import { useEvent, useEventListener } from 'expo';

interface ViewerVideoProps {
  attachment: Attachment;
  /** The page on screen; paging away pauses. */
  active: boolean;
  /** On or next to the page on screen; other pages drop their source so only a few players load at once. */
  preload: boolean;
  controlsVisible: boolean;
  /** The viewer is locked while a progress bar is dragged; the auto-hide waits for it. */
  scrubbing: boolean;
  onScrubbingChange: (scrubbing: boolean) => void;
  /** Hides the viewer's overlay and controls once the video has played untouched for a while. */
  onIdle: () => void;
  /** Brings the overlay and controls back: playback stopped (end, interruption) or a screen reader turned on. */
  onShow: () => void;
  /** The viewer's overlay tap, passed to the play buttons so it waits for them. */
  overlayTap: TapGesture;
}

const AUTO_HIDE_MS = 3000;

/** One viewer page's video: starts paused, back to the first frame at the end, played with our own controls. */
export default function ViewerVideo({
  attachment,
  active,
  preload,
  controlsVisible,
  scrubbing,
  onScrubbingChange,
  onIdle,
  onShow,
  overlayTap,
}: Readonly<ViewerVideoProps>) {
  // ref
  const resumeAt = useRef<number | null>(null);

  // state
  // 서명 URL 은 조회마다 바뀌지만 재생 중엔 처음 URL 을 계속 쓴다: 바꾸면 처음부터 다시 불러온다. 만료로 실패하면 새 URL 로 이어 간다.
  const [source, setSource] = useState<string | null>(attachment.downloadUrl ?? null);
  // timeUpdate 는 멈춰 있으면 안 오므로, 미리 불러오기 범위를 벗어났다 돌아오면 sourceLoad 에서 직접 맞춘다
  const [currentTime, setCurrentTime] = useState<number>(0);

  // hooks
  const { width, height } = useWindowDimensions();
  const player = useVideoPlayer(preload ? source : null, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [screenReader, setScreenReader] = useState<boolean>(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled()
      .then(setScreenReader)
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  useEventListener(player, 'playToEnd', () => {
    player.pause();
    player.currentTime = 0;
    setCurrentTime(0);
  });
  useEventListener(player, 'timeUpdate', (e) => setCurrentTime(e.currentTime));
  useEventListener(player, 'sourceLoad', () => {
    const at = resumeAt.current ?? 0;
    if (resumeAt.current !== null) player.currentTime = at;
    resumeAt.current = null;
    setCurrentTime(at);
  });

  // useEffect
  useEffect(() => {
    if (!active) player.pause();
  }, [active, player]);

  // 손대지 않고 재생 중이면 잠시 뒤 정보 · 컨트롤을 숨긴다. 재생 · 멈춤 · 끌기가 바뀌면 다시 센다.
  // 화면 읽기 사용자는 컨트롤을 찾아가야 하므로 숨기지 않는다.
  useEffect(() => {
    if (!active || !isPlaying || !controlsVisible || scrubbing || screenReader) return;
    const id = setTimeout(onIdle, AUTO_HIDE_MS);
    return () => clearTimeout(id);
  }, [active, isPlaying, controlsVisible, scrubbing, screenReader, onIdle]);

  // 숨긴 채 멈추면(끝까지 재생, 전화 등으로 끊김) 닫기 · 재생 버튼이 없는 화면이 남는다: 다시 보인다.
  // 화면 읽기를 켜면 숨은 컨트롤을 찾을 수 없으므로 역시 다시 보인다.
  useEffect(() => {
    if (active && (!isPlaying || screenReader)) onShow();
  }, [active, isPlaying, screenReader, onShow]);

  useEffect(() => {
    const latest = attachment.downloadUrl ?? null;
    if (!latest || latest === source || (source && status !== 'error')) return;
    resumeAt.current = player.currentTime;
    setSource(latest);
  }, [status, attachment.downloadUrl, source, player]);

  // handle
  const handleSeek = (t: number) => {
    const at = Math.min(Math.max(t, 0), player.duration || 0);
    player.currentTime = at;
    // 멈춰 있으면 timeUpdate 가 오지 않으므로 표시 시간도 바로 맞춘다
    setCurrentTime(at);
  };

  return (
    <View style={{ width, height }}>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="contain"
        style={{ width, height }}
        accessibilityLabel={attachment.originalFilename}
      />
      {controlsVisible && (
        <VideoControls
          playing={isPlaying}
          currentTime={currentTime}
          duration={player.duration}
          onToggle={() => (isPlaying ? player.pause() : player.play())}
          onSeek={handleSeek}
          onScrubbingChange={onScrubbingChange}
          overlayTap={overlayTap}
        />
      )}
    </View>
  );
}
