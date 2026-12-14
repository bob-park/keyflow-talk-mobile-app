import { useEffect, useRef } from 'react';

import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';

import { useTranslation } from 'react-i18next';

interface RoomHeaderProps {
  title: string;
  /** 방에 남아 있는 멤버 수; 불러오기 전엔 `undefined` */
  memberCount: number | undefined;
  /** 없으면 뒤로 가기 버튼을 숨긴다(넓은 화면: 방은 사이드바에서 바꾼다) */
  onBack?: () => void;
  onMembers: () => void;
  /** 방 메뉴; 내 멤버를 알기 전엔 없다 */
  onMore?: () => void;
}

/** 대화방 위 띠: 뒤로, 방 이름, 다시 연결 중 표시, 멤버(수), 방 메뉴 */
export default function RoomHeader({ title, memberCount, onBack, onMembers, onMore }: Readonly<RoomHeaderProps>) {
  // store
  const connection = useStore((s) => s.connection);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  const insets = useSafeAreaInsets();

  // ref
  const prevConnectionRef = useRef(connection);

  // useEffect
  // 연결이 끊기면 화면 낭독기에도 알린다: Android 는 아래 live region 이, iOS 는 여기서 읽는다
  useEffect(() => {
    const wasConnected = prevConnectionRef.current === 'connected';
    prevConnectionRef.current = connection;
    if (Platform.OS === 'ios' && wasConnected && connection !== 'connected') {
      AccessibilityInfo.announceForAccessibility(t('chat.reconnecting'));
    }
  }, [connection]);

  return (
    <View
      className="border-content/10 dark:border-content-dark/10 flex-row items-center gap-1 border-b pr-1 pb-1"
      style={{ paddingTop: insets.top }}
    >
      {onBack ? (
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.closeRoom')}
          onPress={onBack}
        >
          <Icon name="chevronLeft" size={22} color={colors.content} />
        </Pressable>
      ) : (
        <View className="w-3" />
      )}
      <Text
        className="text-content dark:text-content-dark min-w-0 shrink text-base font-semibold"
        accessibilityRole="header"
        numberOfLines={1}
      >
        {title}
      </Text>
      {connection !== 'connected' && (
        // 점만으로는 밝은 바탕에서 약하다: 글로도 알린다
        <View
          className="min-w-0 shrink flex-row items-center gap-1.5 pl-1"
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
        >
          <View className="bg-warning dark:bg-warning-dark size-2 rounded-full" />
          <Text className="text-muted dark:text-muted-dark text-xs" numberOfLines={1}>
            {t('chat.reconnecting')}
          </Text>
        </View>
      )}
      <Pressable
        className="ml-auto h-11 min-w-11 flex-row items-center justify-center gap-1 pl-2 active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={
          memberCount === undefined ? t('chat.members') : t('chat.membersWithCount', { count: memberCount })
        }
        onPress={onMembers}
      >
        <Icon name="users" size={18} color={colors.muted} />
        {memberCount !== undefined && (
          <Text className="text-muted dark:text-muted-dark text-xs tabular-nums">{memberCount}</Text>
        )}
      </Pressable>
      {onMore && (
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.roomActions')}
          onPress={onMore}
        >
          <Icon name="more" size={20} color={colors.content} />
        </Pressable>
      )}
    </View>
  );
}
