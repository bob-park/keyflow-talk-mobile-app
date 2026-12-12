import { Pressable, Text, View } from 'react-native';

import { replyPreviewText, useReplySenderName } from '@/domain/chat/components/ReplyQuote';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import type { ReplyTo } from '@/utils/reply';

import { useTranslation } from 'react-i18next';

/** 답장 중일 때 입력창 위: 누구의 무엇에 답하는지와 취소 버튼 */
export default function ReplyBar({ reply, onCancel }: Readonly<{ reply: ReplyTo; onCancel: () => void }>) {
  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  const name = useReplySenderName(reply);

  return (
    <EditBar
      title={t('chat.replyingTo', { name })}
      body={replyPreviewText(reply, t)}
      cancelLabel={t('chat.cancelReply')}
      closeColor={colors.muted}
      onCancel={onCancel}
    />
  );
}

/** 입력창 위 한 줄 띠(답장 · 수정 공용): 왼쪽 2px 선 + 제목 + 미리보기, 오른쪽 닫기 */
export function EditBar({
  title,
  body,
  cancelLabel,
  closeColor,
  onCancel,
}: Readonly<{ title: string; body: string; cancelLabel: string; closeColor: string; onCancel: () => void }>) {
  return (
    <View className="flex-row items-center gap-1 pt-2 pl-4">
      <View className="border-accent dark:border-accent-dark min-w-0 flex-1 border-l-2 pl-[7px]">
        <Text className="text-content dark:text-content-dark text-xs leading-4 font-semibold" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-muted dark:text-muted-dark text-xs leading-4" numberOfLines={1}>
          {body}
        </Text>
      </View>
      <Pressable
        className="size-11 items-center justify-center active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={cancelLabel}
        onPress={onCancel}
      >
        <Icon name="close" size={14} color={closeColor} />
      </Pressable>
    </View>
  );
}
