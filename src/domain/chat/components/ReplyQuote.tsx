import { Pressable, Text, View } from 'react-native';

import { useUserSummary } from '@/domain/users/queries/userSummary';
import { replyPreview } from '@/utils/reply';
import type { ReplyTo } from '@/utils/reply';

import cx from 'classnames';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

/** 인용의 둘째 줄을 읽는 사람의 언어로 */
export function replyPreviewText(reply: ReplyTo, t: TFunction): string {
  const preview = replyPreview(reply);
  switch (preview.kind) {
    case 'text':
      return preview.text;
    case 'media':
      return t('chat.photoCount', { count: preview.count });
    case 'file':
      return preview.more > 0 ? `${preview.name} ${t('chat.andMore', { n: preview.more })}` : preview.name;
    default:
      return t('chat.file');
  }
}

/** 원본을 보낸 사람의 지금 이름: 방을 나갔을 수도 있어서 사용자 조회로 얻는다 */
export function useReplySenderName(reply: ReplyTo): string {
  // hooks
  const { t } = useTranslation();

  // queries
  const { summary } = useUserSummary(reply.senderId);

  return summary?.username ?? t('chat.unknownUser');
}

interface ReplyQuoteProps {
  reply: ReplyTo;
  mine: boolean;
  onJump: (messageId: string) => void;
}

/** 답장 말풍선 위의 원본 인용: 보낸 사람, 한 줄 미리보기. 누르면 원본으로 간다 */
export default function ReplyQuote({ reply, mine, onJump }: Readonly<ReplyQuoteProps>) {
  // hooks
  const { t } = useTranslation();
  const name = useReplySenderName(reply);

  const preview = replyPreviewText(reply, t);

  return (
    <Pressable
      className="mt-0.5 mb-1.5 active:opacity-60"
      accessibilityRole="button"
      accessibilityLabel={t('chat.jumpToOriginalLabel', { name, preview })}
      onPress={() => onJump(reply.id)}
    >
      <View
        className={cx(
          'border-l-2 pl-[7px]',
          mine ? 'border-on-accent/80 dark:border-on-accent-dark/80' : 'border-accent dark:border-accent-dark',
        )}
      >
        <Text
          className={cx(
            'text-xs leading-4 font-semibold',
            mine ? 'text-on-accent dark:text-on-accent-dark' : 'text-content dark:text-content-dark',
          )}
          numberOfLines={1}
        >
          {name}
        </Text>
        <Text
          className={cx(
            'text-xs leading-4',
            mine ? 'text-on-accent dark:text-on-accent-dark' : 'text-content dark:text-content-dark opacity-80',
          )}
          numberOfLines={1}
        >
          {preview}
        </Text>
      </View>
    </Pressable>
  );
}
