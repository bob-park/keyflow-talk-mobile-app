import { useState } from 'react';

import { Alert, Pressable, Text } from 'react-native';

import { useToggleMute } from '@/domain/chat/queries/members';
import { useSetRoomPinned } from '@/domain/chat/queries/pins';
import { useDeleteRoom, useLeaveRoom } from '@/domain/chat/queries/rooms';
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
  const setRoomPinned = useSetRoomPinned();

  // queries
  const { toggleMute, isLoading: muting } = useToggleMute(view.room.id);
  const { leave } = useLeaveRoom();
  const { deleteRoom } = useDeleteRoom();

  const { room, me, pinned } = view;
  const isDark = colorScheme === 'dark';
  // Icon 은 색 값을 받는다: --color-content / --color-error 와 같은 값
  const contentColor = isDark ? '#ffffff' : '#000000';
  const errorColor = isDark ? '#ff705d' : '#c9303a';

  // handle
  const close = () => setOpen(false);

  const handlePin = () => {
    setRoomPinned(room.id, !pinned);
    close();
  };

  const handleMute = () => {
    if (me) toggleMute(me);
    close();
  };

  // 시트를 먼저 닫으면 iOS 에서 시트와 함께 확인 창이 사라진다: 답한 뒤에 닫는다
  const confirm = (title: string, body: string, confirmLabel: string, onConfirm: () => void) =>
    Alert.alert(
      title,
      body,
      [
        { text: t('chat.cancel'), style: 'cancel', onPress: close },
        {
          text: confirmLabel,
          style: 'destructive',
          onPress: () => {
            onConfirm();
            close();
            onGone?.();
          },
        },
      ],
      { onDismiss: close },
    );

  const handleLeave = () => {
    if (me) confirm(t('chat.leaveConfirmTitle'), t('chat.leaveConfirmBody'), t('chat.leaveConfirm'), () => leave(me));
  };

  // useDeleteRoom 이 고정도 푼다
  const handleDelete = () =>
    confirm(
      t('chat.deleteRoomConfirmTitle', { name: view.title }),
      t('chat.deleteRoomConfirmBody'),
      t('chat.deleteRoom'),
      () => deleteRoom(room.id),
    );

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
      {item('pin', pinned ? t('chat.unpin') : t('chat.pin'), handlePin)}
      {/* 바꾸는 중엔 `me.muted` 가 아직 옛 값이라 다시 누르면 아무 일도 없다: 끝날 때까지 막는다 */}
      {me && item('bellOff', me.muted ? t('chat.unmute') : t('chat.mute'), handleMute, false, muting)}
      {/* 서버가 방장의 나가기를 막는다(400 OWNER_CANNOT_LEAVE) */}
      {me && !me.owner && item('logout', t('chat.leave'), handleLeave, true)}
      {me?.owner && item('trash', t('chat.deleteRoom'), handleDelete, true)}
    </BottomSheet>
  );
}
