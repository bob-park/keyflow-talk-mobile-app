import { useState } from 'react';

import { Pressable, Text } from 'react-native';

import useRoomActions from '@/domain/chat/components/useRoomActions';
import Icon from '@/shared/components/icons/Icon';
import type { IconName } from '@/shared/components/icons/Icon';
import BottomSheet from '@/shared/components/sheet/BottomSheet';
import type { RoomView } from '@/utils/rooms';

import cx from 'classnames';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

interface RoomActionsSheetProps {
  view: RoomView;
  onClose: () => void;
  /** 나가기·삭제를 확인했을 때(요청이 끝나기 전): 열려 있는 대화방 화면이 목록으로 돌아간다 */
  onGone?: () => void;
}

/** 방을 길게 누르면 아래에서 올라오는 메뉴: 고정, 알림 끄기/켜기, 나가기(방장은 삭제) */
export default function RoomActionsSheet({ view, onClose, onGone }: Readonly<RoomActionsSheetProps>) {
  // state
  // 닫히는 애니메이션이 끝난 뒤에 부모의 `onClose` 가 시트를 내린다
  const [open, setOpen] = useState<boolean>(true);

  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();

  const close = () => setOpen(false);
  const { togglePin, toggleMuted, muting, canLeave, leaveRoom, removeRoom } = useRoomActions(view, {
    onDone: close,
    onGone,
  });

  const { me, pinned } = view;
  const isDark = colorScheme === 'dark';
  // Icon 은 색 값을 받는다: --color-content / --color-error 와 같은 값
  const contentColor = isDark ? '#ffffff' : '#000000';
  const errorColor = isDark ? '#ff705d' : '#c9303a';

  const item = (icon: IconName, label: string, onPress: () => void, danger = false, disabled = false) => (
    <Pressable
      className={cx('min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60', disabled && 'opacity-40')}
      accessibilityRole="menuitem"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      <Icon name={icon} size={20} color={danger ? errorColor : contentColor} />
      <Text
        className={
          danger ? 'text-error dark:text-error-dark text-base' : 'text-content dark:text-content-dark text-base'
        }
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <BottomSheet visible={open} onClose={close} onHidden={onClose} accessibilityLabel={t('chat.roomActions')}>
      <Text className="text-muted dark:text-muted-dark px-5 py-3 text-sm font-semibold" numberOfLines={1}>
        {view.title}
      </Text>
      {item('pin', pinned ? t('chat.unpin') : t('chat.pin'), togglePin)}
      {me && item('bellOff', me.muted ? t('chat.unmute') : t('chat.mute'), toggleMuted, false, muting)}
      {canLeave && item('logout', t('chat.leave'), leaveRoom, true)}
      {me?.owner && item('trash', t('chat.deleteRoom'), removeRoom, true)}
    </BottomSheet>
  );
}
