import { Pressable, Text, View } from 'react-native';

import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import { parseServerDate, relativeTime } from '@/utils/relativeTime';
import type { TimeDict } from '@/utils/relativeTime';
import { unreadBadge } from '@/utils/rooms';
import type { RoomView } from '@/utils/rooms';

import cx from 'classnames';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

interface RoomItemProps {
  view: RoomView;
  now: Date;
  time: TimeDict;
  onPress: (view: RoomView) => void;
  onLongPress: (view: RoomView) => void;
}

/** 방 목록 한 줄: 아바타, 제목, 마지막 활동 시각, 마지막 메시지, 알림 꺼짐 아이콘, 안 읽은 수 배지 */
export default function RoomItem({ view, now, time, onPress, onLongPress }: Readonly<RoomItemProps>) {
  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();

  const { room, title, me, members, last, unread } = view;
  const others = members.filter((m) => m.userId !== me?.userId && m.leftAt === null);
  // 1:1 방만 상대 사진을 쓴다. 여럿이 있는 방은 방 이름 첫 글자
  const partnerId = others.length === 1 ? others[0]?.userId : undefined;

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
  // Icon 은 색 값을 받는다: --color-muted 와 같은 값
  const mutedColor = colorScheme === 'dark' ? '#a6a6a6' : '#656565';

  const label = [title, muted && t('chat.muted'), badge && t('chat.unread', { n: badge }), when, preview]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      className="flex-row items-center gap-2.5 py-2 active:opacity-60"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'longpress', label: t('chat.roomActions') }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onLongPress(view)}
      onPress={() => onPress(view)}
      onLongPress={() => onLongPress(view)}
    >
      <UserAvatar userUniqueId={partnerId} name={title} size={38} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text className="text-content dark:text-content-dark shrink text-sm font-semibold" numberOfLines={1}>
            {title}
          </Text>
          {muted && <Icon name="bellOff" size={13} color={mutedColor} />}
          <Text className="text-muted dark:text-muted-dark ml-auto text-[11px] tabular-nums">{when}</Text>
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
              <Text className="text-on-accent dark:text-on-accent-dark text-center text-[10px] leading-4 font-semibold">
                {badge}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
