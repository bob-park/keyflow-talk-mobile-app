import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as Clipboard from 'expo-clipboard';

import type { ChatMessage } from '@/domain/chat/apis/chat.dto';
import { useDeleteMessage } from '@/domain/chat/queries/messages';
import Icon from '@/shared/components/icons/Icon';
import type { IconName } from '@/shared/components/icons/Icon';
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
  // store
  const setReply = useStore((s) => s.setReply);
  const setEditing = useStore((s) => s.setEditing);

  // hooks
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const colors = useIconColors();
  const insets = useSafeAreaInsets();

  // queries
  const { remove } = useDeleteMessage(message.roomId);

  const copyable = !message.deleted && !message.pending && !message.failed && message.type === 'TEXT';

  // handle
  const handleReply = () => {
    setReply(message.roomId, replyToOf(message));
    onClose();
  };

  const handleCopy = () => {
    Clipboard.setStringAsync(message.contents ?? '').catch(() => Alert.alert(t('chat.copyFailed')));
    onClose();
  };

  const handleEdit = () => {
    setEditing(message.id);
    onClose();
  };

  const handleDelete = () => {
    // 시트를 먼저 닫으면 iOS 에서 시트와 함께 확인 창이 사라진다: 답한 뒤에 닫는다
    Alert.alert(
      t('chat.deleteConfirmTitle'),
      t('chat.deleteConfirmBody'),
      [
        { text: t('chat.cancel'), style: 'cancel', onPress: onClose },
        {
          text: t('chat.deleteConfirm'),
          style: 'destructive',
          onPress: () => {
            remove(message);
            onClose();
          },
        },
      ],
      { onDismiss: onClose },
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
    <Modal visible transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable
        className="flex-1 bg-black/30"
        accessibilityRole="button"
        accessibilityLabel={t('chat.cancel')}
        onPress={onClose}
      />
      <View
        className="bg-surface dark:bg-surface-dark rounded-t-container pt-2"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
        accessibilityRole="menu"
        accessibilityLabel={t('chat.messageActions')}
      >
        {canReply(message) && item('reply', t('chat.reply'), handleReply)}
        {copyable && item('copy', t('chat.copy'), handleCopy)}
        {canEdit(message, mine) && item('edit', t('chat.edit'), handleEdit)}
        {canDelete(message, mine) && item('trash', t('chat.delete'), handleDelete, true)}
      </View>
    </Modal>
  );
}
