import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';

import { useUserSummary } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import useTimeDict from '@/shared/hooks/useTimeDict';
import { relativeTime } from '@/utils/relativeTime';

import { useTranslation } from 'react-i18next';

// 밝은 사진 위에서도 흰 글자가 읽히게 화면 끝에서 투명으로 옅어지는 막
const SCRIM = ['rgba(0, 0, 0, 0.6)', 'rgba(0, 0, 0, 0)'] as const;

interface ViewerOverlayProps {
  /** Missing for system messages: no avatar or name. */
  senderId?: string;
  sentAt?: Date;
  filename: string;
  /** 0-based place in the viewer's list. */
  index: number;
  total: number;
  visible: boolean;
  /** The current item is downloading for the share sheet. */
  sharing: boolean;
  onClose: () => void;
  onShare: () => void;
}

function Sender({ senderId, sentAt }: Readonly<{ senderId: string; sentAt?: Date }>) {
  // hooks
  const time = useTimeDict();

  // queries
  const { summary } = useUserSummary(senderId);

  const name = summary?.username ?? '';

  return (
    <View className="min-w-0 flex-1 flex-row items-center gap-2">
      <UserAvatar userUniqueId={senderId} name={name} size={28} />
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-semibold text-white" numberOfLines={1}>
          {name}
        </Text>
        {sentAt && (
          <Text className="text-xs text-white/80" numberOfLines={1}>
            {relativeTime(sentAt, new Date(), time)}
          </Text>
        )}
      </View>
    </View>
  );
}

/** The viewer's top bar (close, sender, time, share) and bottom bar (filename, position) over dark scrims. */
export default function ViewerOverlay({
  senderId,
  sentAt,
  filename,
  index,
  total,
  visible,
  sharing,
  onClose,
  onShare,
}: Readonly<ViewerOverlayProps>) {
  // hooks
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  if (!visible) return null;

  return (
    <Animated.View
      className="absolute inset-0 justify-between"
      pointerEvents="box-none"
      entering={reduceMotion ? undefined : FadeIn}
      exiting={reduceMotion ? undefined : FadeOut}
    >
      {/* 막의 빈 곳을 누르면 아래 사진의 탭(가리기)으로 넘어간다 */}
      <LinearGradient colors={SCRIM} pointerEvents="box-none" style={{ paddingTop: insets.top + 4, paddingBottom: 24 }}>
        <View className="flex-row items-center gap-2 px-3" pointerEvents="box-none">
          <Pressable
            className="size-11 items-center justify-center rounded-full bg-black/40 active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel={t('chat.closeViewer')}
            onPress={onClose}
          >
            <Icon name="close" size={20} color="#ffffff" />
          </Pressable>
          {senderId !== undefined ? (
            <Sender senderId={senderId} sentAt={sentAt} />
          ) : (
            <View className="flex-1" pointerEvents="none" />
          )}
          <Pressable
            className="size-11 items-center justify-center rounded-full bg-black/40 active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel={t('chat.share')}
            accessibilityState={{ disabled: sharing, busy: sharing }}
            disabled={sharing}
            onPress={onShare}
          >
            {sharing ? <ActivityIndicator color="#ffffff" /> : <Icon name="upload" size={20} color="#ffffff" />}
          </Pressable>
        </View>
      </LinearGradient>
      <LinearGradient
        colors={SCRIM}
        start={{ x: 0, y: 1 }}
        end={{ x: 0, y: 0 }}
        pointerEvents="box-none"
        style={{ paddingTop: 24, paddingBottom: insets.bottom + 12 }}
      >
        {/* 위치는 말줄임되는 이름 밖에 둬서 긴 이름에 밀려나지 않는다 */}
        <View className="flex-row items-center gap-3 px-4" pointerEvents="box-none">
          <Text className="min-w-0 flex-1 text-sm text-white" numberOfLines={1}>
            {filename}
          </Text>
          {total > 1 && (
            <Text className="text-sm font-semibold text-white tabular-nums">
              {t('chat.photoPosition', { index: index + 1, total })}
            </Text>
          )}
        </View>
      </LinearGradient>
    </Animated.View>
  );
}
