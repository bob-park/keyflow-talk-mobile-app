import { useState } from 'react';

import { Alert, Pressable, Text } from 'react-native';

import * as Clipboard from 'expo-clipboard';

import type { ChatMessage } from '@/domain/chat/apis/chat.dto';
import { useDeleteMessage } from '@/domain/chat/queries/messages';
import Icon from '@/shared/components/icons/Icon';
import type { IconName } from '@/shared/components/icons/Icon';
import BottomSheet from '@/shared/components/sheet/BottomSheet';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';
import { canDelete, canEdit } from '@/utils/messages';
import { canReply, replyToOf } from '@/utils/reply';

import { useTranslation } from 'react-i18next';

interface MessageActionsSheetProps {
  message: ChatMessage;
  mine: boolean;
  onClose: () => void;
}

/** 메시지를 길게 누르면 아래에서 올라오는 메뉴: 답장, 복사, 수정, 삭제 (데스크톱의 마우스 오버 툴바 대신) */
export default function MessageActionsSheet({ message, mine, onClose }: Readonly<MessageActionsSheetProps>) {
  // state
  // 닫히는 애니메이션이 끝난 뒤에 부모의 `onClose` 가 시트를 내린다
  const [open, setOpen] = useState<boolean>(true);

  // store
  const setReply = useStore((s) => s.setReply);
  const setEditing = useStore((s) => s.setEditing);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();

  // queries
  const { remove } = useDeleteMessage(message.roomId);

  const copyable = !message.deleted && !message.pending && !message.failed && message.type === 'TEXT';

  // handle
  const close = () => setOpen(false);

  const handleReply = () => {
    setReply(message.roomId, replyToOf(message));
    close();
  };

  const handleCopy = () => {
    Clipboard.setStringAsync(message.contents ?? '').catch(() => Alert.alert(t('chat.copyFailed')));
    close();
  };

  const handleEdit = () => {
    setEditing(message.id);
    close();
  };

  const handleDelete = () => {
    // 시트를 먼저 닫으면 iOS 에서 시트와 함께 확인 창이 사라진다: 답한 뒤에 닫는다
    Alert.alert(
      t('chat.deleteConfirmTitle'),
      t('chat.deleteConfirmBody'),
      [
        { text: t('chat.cancel'), style: 'cancel', onPress: close },
        {
          text: t('chat.deleteConfirm'),
          style: 'destructive',
          onPress: () => {
            remove(message);
            close();
          },
        },
      ],
      { onDismiss: close },
    );
  };

  const item = (icon: IconName, label: string, onPress: () => void, danger = false) => (
    <Pressable
      className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
      accessibilityRole="menuitem"
      onPress={onPress}
    >
      <Icon name={icon} size={20} color={danger ? colors.error : colors.content} />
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
    <BottomSheet visible={open} onClose={close} onHidden={onClose} accessibilityLabel={t('chat.messageActions')}>
      {canReply(message) && item('reply', t('chat.reply'), handleReply)}
      {copyable && item('copy', t('chat.copy'), handleCopy)}
      {canEdit(message, mine) && item('edit', t('chat.edit'), handleEdit)}
      {canDelete(message, mine) && item('trash', t('chat.delete'), handleDelete, true)}
    </BottomSheet>
  );
}
