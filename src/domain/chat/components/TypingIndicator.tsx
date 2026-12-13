import { useEffect, useState } from 'react';

import { Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useUserSummary } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import { useStore } from '@/shared/store/rootStore';
import { activeTypers } from '@/utils/typing';

import { useTranslation } from 'react-i18next';

const MAX_AVATARS = 3;
const EXPIRY_CHECK_MS = 1000;

function Dot({ index }: Readonly<{ index: number }>) {
  // hooks
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0.35);

  // useEffect
  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withDelay(
      index * 160,
      withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.35, { duration: 320 })), -1),
    );
  }, [index, opacity, reduceMotion]);

  // handle
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View className="bg-muted dark:bg-muted-dark size-[5px] rounded-full" style={style} />;
}

function TyperAvatar({ userId, overlap }: Readonly<{ userId: string; overlap: boolean }>) {
  // queries
  const { summary } = useUserSummary(userId);

  return (
    <View className={overlap ? '-ml-2.5' : undefined}>
      <UserAvatar userUniqueId={userId} name={summary?.username} size={28} />
    </View>
  );
}

/**
 * 다른 멤버가 입력 중일 때 목록 맨 아래 줄: 아바타, 첫 사람 이름, 점 3개 말풍선. `false` 가 오지 않은 표시는
 * `activeTypers` 가 10초 뒤 버린다. 타이머는 누군가 입력 중일 때만 돈다.
 */
export default function TypingIndicator({ roomId, onShown }: Readonly<{ roomId: string; onShown?: () => void }>) {
  // state
  const [now, setNow] = useState<number>(() => Date.now());

  // store
  const marks = useStore((s) => s.typing[roomId]);
  const setTyping = useStore((s) => s.setTyping);

  // useEffect
  useEffect(() => {
    if (!marks) return;
    const id = setInterval(() => {
      const at = Date.now();
      const active = new Set(activeTypers(marks, at));
      for (const userId of Object.keys(marks)) if (!active.has(userId)) setTyping(roomId, userId, null);
      setNow(at);
    }, EXPIRY_CHECK_MS);

    return () => clearInterval(id);
  }, [marks, roomId, setTyping]);

  // 마지막 틱보다 새 표시는 지금으로 본다
  const typers = activeTypers(marks, Math.max(now, ...Object.values(marks ?? {})));
  const first = typers[0];

  return first ? <TypingRow first={first} typers={typers} onShown={onShown} /> : null;
}

function TypingRow({ first, typers, onShown }: Readonly<{ first: string; typers: string[]; onShown?: () => void }>) {
  // hooks
  const { t } = useTranslation();

  // queries
  const { summary } = useUserSummary(first);

  const name = summary?.username ?? t('chat.unknownUser');
  const others = typers.length - 1;

  return (
    <View
      className="mt-1.5 flex-row items-start gap-2"
      accessible
      accessibilityLiveRegion="polite"
      onLayout={onShown}
      accessibilityLabel={others > 0 ? t('chat.typingMany', { name, n: others }) : t('chat.typingOne', { name })}
    >
      <View className="flex-row">
        {typers.slice(0, MAX_AVATARS).map((userId, i) => (
          <TyperAvatar key={userId} userId={userId} overlap={i > 0} />
        ))}
      </View>
      <View className="items-start gap-[3px]">
        <Text className="text-content dark:text-content-dark text-xs font-semibold">
          {others > 0 ? t('chat.typingNames', { name, n: others }) : name}
        </Text>
        <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-bubble h-10 flex-row items-center gap-[3px] rounded-tl-[4px] px-4">
          {[0, 1, 2].map((i) => (
            <Dot key={i} index={i} />
          ))}
        </View>
      </View>
    </View>
  );
}
