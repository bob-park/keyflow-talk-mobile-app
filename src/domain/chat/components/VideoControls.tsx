import { useEffect, useState } from 'react';

import { Text, View } from 'react-native';
import { GestureDetector, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import type { TapGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';

import Icon from '@/shared/components/icons/Icon';
import { formatDuration } from '@/utils/viewer';

import { useTranslation } from 'react-i18next';

const SEEK_STEP = 5;
// 받침(black/60) 위 가장자리를 영상 쪽으로 옅게 풀어 띠처럼 보이지 않게 한다
const FADE_IN = ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)'] as const;

interface VideoControlsProps {
  playing: boolean;
  currentTime: number;
  duration: number;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  onScrubbingChange: (scrubbing: boolean) => void;
  /** The viewer's overlay tap; it waits for the play buttons so pressing one doesn't also hide the overlay. */
  overlayTap: TapGesture;
}

/** Play/pause as a tap: movement fails it so swiping down or paging still works, and it blocks the viewer's overlay tap. */
function PlayButton({
  playing,
  size,
  className,
  onToggle,
  overlayTap,
}: Readonly<{ playing: boolean; size: number; className: string; onToggle: () => void; overlayTap: TapGesture }>) {
  // hooks
  const { t } = useTranslation();
  const press = useTapGesture({
    maxDistance: 10,
    block: overlayTap,
    runOnJS: true,
    onActivate: onToggle,
  });

  return (
    <GestureDetector gesture={press}>
      <View
        className={`items-center justify-center rounded-full ${className}`}
        accessible
        accessibilityRole="button"
        accessibilityLabel={t(playing ? 'chat.pause' : 'chat.play')}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={onToggle}
      >
        <Icon name={playing ? 'pause' : 'play'} size={size} color="#ffffff" />
      </View>
    </GestureDetector>
  );
}

/** The viewer's video controls: a big center play/pause and a bottom row with play/pause, a draggable progress bar and the time. */
export default function VideoControls({
  playing,
  currentTime,
  duration,
  onToggle,
  onSeek,
  onScrubbingChange,
  overlayTap,
}: Readonly<VideoControlsProps>) {
  // state
  const [barWidth, setBarWidth] = useState<number>(0);
  const [scrubTime, setScrubTime] = useState<number | null>(null);

  // hooks
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const shown = scrubTime ?? currentTime;
  const progress = duration > 0 ? Math.min(Math.max(shown / duration, 0), 1) : 0;

  // useEffect
  // 끄는 중에 사라져도 뷰어의 닫기 · 넘기기가 잠긴 채로 남지 않게
  useEffect(() => () => onScrubbingChange(false), [onScrubbingChange]);

  // handle
  const scrubTo = (x: number) => {
    const time = barWidth > 0 ? (Math.min(Math.max(x, 0), barWidth) / barWidth) * duration : 0;
    setScrubTime(time);
    onSeek(time);
  };

  // 손을 대자마자(1ms) 활성화해서 뷰어의 탭 · 쓸어 닫기보다 먼저 이긴다; 가로 넘기기는 scrubbing 으로 뷰어가 막는다.
  const scrub = usePanGesture({
    activateAfterLongPress: 1,
    maxPointers: 1,
    runOnJS: true,
    onActivate: (e) => {
      onScrubbingChange(true);
      scrubTo(e.x);
    },
    onUpdate: (e) => scrubTo(e.x),
    onFinalize: () => {
      setScrubTime(null);
      onScrubbingChange(false);
    },
  });

  return (
    <Animated.View
      className="absolute inset-0"
      pointerEvents="box-none"
      entering={reduceMotion ? undefined : FadeIn}
      exiting={reduceMotion ? undefined : FadeOut}
    >
      {/* 가운데 버튼은 멈춰 있을 때만: 재생 중엔 영상을 가리지 않고 아래 줄 버튼으로 멈춘다 */}
      <View className="flex-1 items-center justify-center" pointerEvents="box-none">
        {!playing && (
          <PlayButton
            playing={false}
            size={28}
            className="size-16 bg-black/40"
            onToggle={onToggle}
            overlayTap={overlayTap}
          />
        )}
      </View>
      {/* 뷰어 아래쪽 막(파일 이름 줄) 위에 놓는다; 흰 프레임 위에서도 시간 글자가 4.5:1 이상 되게 줄 뒤를 black/60 으로 받친다 */}
      <LinearGradient colors={FADE_IN} style={{ height: 24 }} pointerEvents="none" />
      <View className="bg-black/60" style={{ paddingBottom: insets.bottom + 48 }} pointerEvents="box-none">
        <View className="flex-row items-center gap-2 px-3" pointerEvents="box-none">
          <PlayButton playing={playing} size={20} className="size-11" onToggle={onToggle} overlayTap={overlayTap} />
          {/* iOS 에서는 GestureDetector 가 레이아웃에서 빠지지 않아 안쪽 flex-1 이 폭 0 이 된다: 바깥에서 재고 안쪽엔 폭을 직접 준다 */}
          <View className="h-11 min-w-0 flex-1" onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
            <GestureDetector gesture={scrub}>
              <View
                className="h-11 justify-center"
                style={{ width: barWidth }}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={t('chat.seek')}
                accessibilityValue={{ text: `${formatDuration(shown)} / ${formatDuration(duration)}` }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) =>
                  onSeek(currentTime + (e.nativeEvent.actionName === 'increment' ? SEEK_STEP : -SEEK_STEP))
                }
              >
                <View className="h-1 overflow-hidden rounded-full bg-white/30">
                  <View className="h-full bg-white" style={{ width: `${progress * 100}%` }} />
                </View>
                <View
                  className="absolute size-3 rounded-full bg-white"
                  style={{ left: progress * barWidth - 6 }}
                  pointerEvents="none"
                />
              </View>
            </GestureDetector>
          </View>
          <Text className="text-xs text-white tabular-nums">
            {formatDuration(shown)} / {formatDuration(duration)}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}
