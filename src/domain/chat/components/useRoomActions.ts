import { Alert } from 'react-native';

import { useToggleMute } from '@/domain/chat/queries/members';
import { useSetRoomPinned } from '@/domain/chat/queries/pins';
import { useDeleteRoom, useLeaveRoom } from '@/domain/chat/queries/rooms';
import type { RoomView } from '@/utils/rooms';

import { useTranslation } from 'react-i18next';

interface RoomActionsOptions {
  /** 동작을 마쳤을 때(확인 창은 답한 뒤): 메뉴 시트나 밀어 연 줄을 닫는다 */
  onDone: () => void;
  /** 나가기·삭제를 확인했을 때(요청이 끝나기 전): 열려 있는 대화방 화면이 목록으로 돌아간다 */
  onGone?: () => void;
}

/** 방 길게 누르기 메뉴와 밀어서 여는 버튼이 함께 쓰는 동작: 고정, 알림 끄기/켜기, 나가기, 삭제 */
export default function useRoomActions(view: RoomView, { onDone, onGone }: RoomActionsOptions) {
  // hooks
  const { t } = useTranslation();
  const setRoomPinned = useSetRoomPinned();

  // queries
  const { toggleMute, isLoading: muting } = useToggleMute(view.room.id);
  const { leave } = useLeaveRoom();
  const { deleteRoom } = useDeleteRoom();

  const { room, me, pinned } = view;

  // handle
  const togglePin = () => {
    setRoomPinned(room.id, !pinned);
    onDone();
  };

  const toggleMuted = () => {
    if (me) toggleMute(me);
    onDone();
  };

  // 시트를 먼저 닫으면 iOS 에서 시트와 함께 확인 창이 사라진다: 답한 뒤에 닫는다
  const confirm = (title: string, body: string, confirmLabel: string, onConfirm: () => void) =>
    Alert.alert(
      title,
      body,
      [
        { text: t('chat.cancel'), style: 'cancel', onPress: onDone },
        {
          text: confirmLabel,
          style: 'destructive',
          onPress: () => {
            onConfirm();
            onDone();
            onGone?.();
          },
        },
      ],
      { onDismiss: onDone },
    );

  const leaveRoom = () => {
    if (me) confirm(t('chat.leaveConfirmTitle'), t('chat.leaveConfirmBody'), t('chat.leaveConfirm'), () => leave(me));
  };

  // useDeleteRoom 이 고정도 푼다
  const removeRoom = () =>
    confirm(
      t('chat.deleteRoomConfirmTitle', { name: view.title }),
      t('chat.deleteRoomConfirmBody'),
      t('chat.deleteRoom'),
      () => deleteRoom(room.id),
    );

  return {
    togglePin,
    toggleMuted,
    /** 바꾸는 중엔 `me.muted` 가 아직 옛 값이라 다시 누르면 아무 일도 없다: 끝날 때까지 막는다 */
    muting,
    /** 서버가 방장의 나가기를 막는다(400 OWNER_CANNOT_LEAVE): 방장이 아닐 때만 */
    canLeave: !!me && !me.owner,
    leaveRoom,
    removeRoom,
  };
}
