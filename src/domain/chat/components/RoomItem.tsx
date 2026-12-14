import { useRef } from 'react';

import { Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import useRoomActions from '@/domain/chat/components/useRoomActions';
import AvatarStack from '@/domain/users/components/AvatarStack';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import type { IconName } from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { parseServerDate, relativeTime } from '@/utils/relativeTime';
import type { TimeDict } from '@/utils/relativeTime';
import { unreadBadge } from '@/utils/rooms';
import type { RoomView } from '@/utils/rooms';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

interface RoomItemProps {
  view: RoomView;
  now: Date;
  time: TimeDict;
  onPress: (view: RoomView) => void;
  onLongPress: (view: RoomView) => void;
  /** 밀어서 버튼을 열기 시작할 때: 부모가 먼저 열려 있던 줄을 닫는다 */
  onSwipeOpen: (row: SwipeableMethods) => void;
  /** 밀어 연 버튼이 닫혔을 때 */
  onSwipeClose: (row: SwipeableMethods) => void;
  /** 넓은 화면에서 오른쪽에 열려 있는 방 */
  selected?: boolean;
}

/**
 * 방 목록 한 줄: 아바타, 제목, 마지막 활동 시각, 마지막 메시지, 알림 꺼짐 아이콘, 안 읽은 수 배지.
 * 오른쪽으로 밀면 고정, 왼쪽으로 밀면 알림 끄기/켜기와 나가기(방장 방은 빼고). 열린 줄을 누르면 닫힌다
 */
export default function RoomItem({
  view,
  now,
  time,
  onPress,
  onLongPress,
  onSwipeOpen,
  onSwipeClose,
  selected = false,
}: Readonly<RoomItemProps>) {
  // ref
  const rowRef = useRef<SwipeableMethods>(null);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  const { togglePin, toggleMuted, muting, canLeave, leaveRoom } = useRoomActions(view, {
    onDone: () => rowRef.current?.close(),
  });

  const { room, title, me, members, last, unread } = view;
  const others = members.filter((m) => m.userId !== me?.userId && m.leftAt === null).map((m) => m.userId);
  // 혼자 남은 방은 내 아바타. 멤버를 아직 못 불러왔으면 방 이름 첫 글자로 두어 줄이 바뀌며 튀지 않게 한다
  const avatarIds = others.length > 0 ? others : me ? [me.userId] : [];

  const lastDate = last ? parseServerDate(last.createdDate) : null;
  const preview = !last
    ? (room.description ?? t('chat.noMessages'))
    : last.deleted
      ? t('chat.deletedMessage')
      : last.type === 'FILE'
        ? t('chat.attachment')
        : (last.contents ?? '');
  const when = lastDate ? relativeTime(lastDate, now, time) : '';
  const badge = unreadBadge(unread);
  const muted = me?.muted ?? false;
  const pinLabel = view.pinned ? t('chat.unpin') : t('chat.pin');
  const muteLabel = muted ? t('chat.unmute') : t('chat.mute');

  const label = [title, muted && t('chat.muted'), badge && t('chat.unread', { n: badge }), when, preview]
    .filter(Boolean)
    .join(', ');

  // 밀기는 화면 읽기로 닿지 않는다: 같은 동작을 접근성 동작으로도 둔다
  const actions = [
    { name: 'longpress', label: t('chat.roomActions') },
    { name: 'pin', label: pinLabel },
    ...(me && !muting ? [{ name: 'mute', label: muteLabel }] : []),
    ...(canLeave ? [{ name: 'leave', label: t('chat.leave') }] : []),
  ];
  const handleAction = (name: string) => {
    if (name === 'longpress') onLongPress(view);
    if (name === 'pin') togglePin();
    if (name === 'mute') toggleMuted();
    if (name === 'leave') leaveRoom();
  };

  // 38pt 원, 누르는 영역은 44pt
  const circle = (
    icon: IconName,
    color: string,
    bg: string,
    a11yLabel: string,
    onPress: () => void,
    disabled = false,
  ) => (
    <Pressable
      className={cx('size-11 items-center justify-center active:opacity-60', disabled && 'opacity-40')}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      <View className={cx('size-[38px] items-center justify-center rounded-full', bg)}>
        <Icon name={icon} size={18} color={color} />
      </View>
    </Pressable>
  );

  return (
    <ReanimatedSwipeable
      ref={rowRef}
      renderLeftActions={() => (
        <View className="w-16 items-center justify-center">
          {circle('pin', colors.onAccent, 'bg-accent dark:bg-accent-dark', pinLabel, togglePin)}
        </View>
      )}
      // 내 멤버 정보가 없으면 버튼이 없다: 빈 영역이 열리지 않게 넘기지 않는다
      renderRightActions={
        me
          ? () => (
              <View className="flex-row items-center gap-3 px-3">
                {circle(
                  muted ? 'bell' : 'bellOff',
                  '#ffffff',
                  'bg-swipe-mute dark:bg-swipe-mute-dark',
                  muteLabel,
                  toggleMuted,
                  muting,
                )}
                {canLeave && circle('logout', '#ffffff', 'bg-error', t('chat.leave'), leaveRoom)}
              </View>
            )
          : undefined
      }
      onSwipeableWillOpen={() => rowRef.current && onSwipeOpen(rowRef.current)}
      onSwipeableClose={() => rowRef.current && onSwipeClose(rowRef.current)}
    >
      {/* 누를 때 흐려지는 건 안쪽만: 바깥 배경은 불투명하게 남아 뒤의 버튼 영역을 가린다 */}
      <View className="bg-body dark:bg-body-dark">
        <Pressable
          className={cx(
            'flex-row items-center gap-2.5 px-4 py-3 active:opacity-60',
            selected && 'bg-content/10 dark:bg-content-dark/10',
          )}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={label}
          accessibilityActions={actions}
          onAccessibilityAction={(e) => handleAction(e.nativeEvent.actionName)}
          onPress={() => onPress(view)}
          onLongPress={() => onLongPress(view)}
        >
          {/* 채우기만으로는 대비가 약하다(데스크탑과 같은 10%): 왼쪽 막대로 한 번 더 알린다 */}
          {selected && (
            <View className="bg-accent dark:bg-accent-dark absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full" />
          )}
          {members.length > 0 && avatarIds.length > 0 ? (
            <AvatarStack userIds={avatarIds} />
          ) : (
            <UserAvatar name={title} size={38} />
          )}
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-1.5">
              <Text className="text-content dark:text-content-dark shrink text-sm font-semibold" numberOfLines={1}>
                {title}
              </Text>
              {muted && <Icon name="bellOff" size={13} color={colors.muted} />}
              <Text className="text-muted dark:text-muted-dark ml-auto text-xs tabular-nums">{when}</Text>
            </View>
            <View className="mt-0.5 flex-row items-center gap-1.5">
              <Text className="text-muted dark:text-muted-dark flex-1 text-xs" numberOfLines={1}>
                {preview}
              </Text>
              {badge && (
                <View
                  className={cx(
                    'min-h-4 min-w-4 rounded-full px-1.5',
                    // 알림을 끈 방은 흐리게 하지 않고 회색으로: 흐리게 하면 숫자가 대비 4.5:1 을 넘지 못했다
                    muted ? 'bg-muted dark:bg-muted-dark' : 'bg-accent dark:bg-accent-dark',
                  )}
                >
                  <Text className="text-on-accent dark:text-on-accent-dark text-center text-xs font-semibold">
                    {badge}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
}
