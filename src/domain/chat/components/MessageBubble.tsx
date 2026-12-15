import { useState } from 'react';

import { Linking, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import type { ChatMessage } from '@/domain/chat/apis/chat.dto';
import AttachmentView from '@/domain/chat/components/AttachmentView';
import LinkPreviewCard from '@/domain/chat/components/LinkPreviewCard';
import ReplyQuote from '@/domain/chat/components/ReplyQuote';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { useFontScale } from '@/shared/providers/theme/ThemeProvider';
import { isHttpUrl, previewLink, splitLinks } from '@/utils/links';
import { isEdited } from '@/utils/messages';
import { parseServerDate, relativeTime } from '@/utils/relativeTime';
import type { TimeDict } from '@/utils/relativeTime';
import { parseReplyTo } from '@/utils/reply';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

/** 이보다 긴 글은 접힌다; 딱 이만큼이면 버튼이 없다 (DESK `CollapsibleText`) */
const MAX_LINES = 4;

export interface MessageActions {
  onRetry: (message: ChatMessage) => void;
  /** 답장의 원본 메시지로 간다 */
  onJump: (messageId: string) => void;
  /** 길게 누르기 메뉴; 할 수 있는 동작이 없는 메시지(전송 중 등)에는 오지 않는다 */
  onActions: (message: ChatMessage) => void;
}

interface MessageBubbleProps extends MessageActions {
  message: ChatMessage;
  mine: boolean;
  /** 꼬리: 상대는 묶음 첫 말풍선 왼쪽 위, 나는 마지막 말풍선 오른쪽 아래 */
  tail: boolean;
  /** 묶음 마지막 말풍선만 시간을 보인다 */
  showTime: boolean;
  now: Date;
  time: TimeDict;
  /** 아직 안 읽은 멤버 수; 0 이면 보이지 않는다 */
  unread: number;
  /** 길게 눌러 할 수 있는 동작이 있는지 */
  hasActions: boolean;
}

/** 묶음의 한 줄: 말풍선, 그 옆 아래에 안 읽은 수·시간 또는 전송 실패·다시 시도 */
export default function MessageBubble({
  message,
  mine,
  tail,
  showTime,
  now,
  time,
  unread,
  hasActions,
  onRetry,
  onJump,
  onActions,
}: Readonly<MessageBubbleProps>) {
  // state
  // 글(메시지와 그 수정본)마다 따로: 재활용된 줄이나 수정된 글은 처음부터 다시 잰다
  const textKey = `${message.id}:${message.lastModifiedDate}`;
  const [foldState, setFoldState] = useState({ key: textKey, overflows: false, expanded: false });
  const measured = foldState.key === textKey ? foldState : { key: textKey, overflows: false, expanded: false };
  // 삭제된 메시지는 접지 않는다: 삭제는 `lastModifiedDate` 를 그대로 둘 수 있어 잰 값이 남는다
  const fold = message.deleted ? { ...measured, overflows: false } : measured;

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  // 흐림 높이와 화살표는 숫자로 정한 크기라 글자 크기 설정과 시스템 배율을 직접 곱한다
  const fontScale = useFontScale() * useWindowDimensions().fontScale;

  // FILE 메시지는 말풍선 대신 사진 그리드·파일 행으로 보인다
  const files = !message.deleted && message.type === 'FILE';
  const text = message.deleted ? t('chat.deletedMessage') : (message.contents ?? '');
  // 다른 클라이언트가 쓴 값일 수 있다: 모양이 다르면 인용 없이 보인다
  const reply = message.deleted ? null : parseReplyTo(message.metadata);
  const edited = !message.deleted && isEdited(message);
  const shownTime = showTime ? relativeTime(parseServerDate(message.createdDate), now, time) : '';
  const textClass = message.deleted
    ? 'text-muted dark:text-muted-dark italic'
    : mine
      ? 'text-on-accent dark:text-on-accent-dark'
      : 'text-content dark:text-content-dark';

  const parts = message.deleted || files ? [] : splitLinks(text);
  const previewUrl = !message.deleted && message.type === 'TEXT' ? previewLink(message.metadata, text) : null;
  const links = parts.filter((part) => part.kind === 'link').map((part) => part.value);
  const collapsed = fold.overflows && !fold.expanded;
  const editedClass = cx('text-xs', !mine && 'opacity-70');
  // 접힌 글의 끝을 말풍선 색으로 덮어 흐린다. 받은 말풍선은 반투명이라 surface 위에 얹힌 불투명 값을 쓴다
  const fadeColor = mine ? colors.accent : colors.bubbleIn;
  const foldLabel = fold.expanded ? t('chat.showLess') : t('chat.showMore');
  // 말풍선이 하나의 VoiceOver 요소라 안쪽 인용·링크는 따로 닿지 않는다: 말풍선의 동작으로 연다
  const a11yActions = [
    ...(hasActions ? [{ name: 'longpress', label: t('chat.messageActions') }] : []),
    ...(reply ? [{ name: 'jump', label: t('chat.jumpToOriginal') }] : []),
    ...links.map((url, i) => ({ name: `link-${i}`, label: url })),
    ...(fold.overflows ? [{ name: 'toggle', label: foldLabel }] : []),
  ];

  // handle
  const openLink = (url: string) => {
    if (isHttpUrl(url)) Linking.openURL(url).catch(() => undefined);
  };

  const handleToggleFold = () => setFoldState({ ...fold, expanded: !fold.expanded });

  const handleAccessibilityAction = (actionName: string) => {
    if (actionName === 'longpress') onActions(message);
    else if (actionName === 'jump' && reply) onJump(reply.id);
    else if (actionName === 'toggle') handleToggleFold();
    else if (actionName.startsWith('link-')) openLink(links[Number(actionName.slice(5))]);
  };

  const bubble = (
    <Pressable
      className={cx(
        'min-w-0 shrink',
        files
          ? 'gap-1'
          : [
              'rounded-bubble px-4 py-2.5',
              message.deleted || !mine ? 'bg-bubble-in dark:bg-bubble-in-dark' : 'bg-accent dark:bg-accent-dark',
              tail && (mine ? 'rounded-br-[4px]' : 'rounded-tl-[4px]'),
            ],
      )}
      // 파일 말풍선은 묶지 않는다: 사진·파일 행이 각자 열기/공유와 길게 누르기 동작을 가진 VoiceOver 요소가 된다
      accessible={files ? false : undefined}
      disabled={!hasActions}
      accessibilityHint={hasActions ? t('chat.messageActions') : undefined}
      accessibilityActions={!files && a11yActions.length > 0 ? a11yActions : undefined}
      onAccessibilityAction={(e) => handleAccessibilityAction(e.nativeEvent.actionName)}
      onLongPress={() => onActions(message)}
    >
      {reply && <ReplyQuote reply={reply} mine={mine && !files} onJump={onJump} />}
      {files ? (
        <AttachmentView message={message} mine={mine} onLongPress={hasActions ? () => onActions(message) : undefined} />
      ) : (
        <View>
          {/* 수정되면 새로 그린다: 안쪽 Text(수정됨)가 붙어도 폭을 다시 재지 않아 글이 잘렸다 */}
          <Text
            key={message.lastModifiedDate}
            className={cx('text-sm', textClass)}
            selectable={false}
            numberOfLines={collapsed ? MAX_LINES : undefined}
            // 잘린 뒤에는 줄 수가 MAX_LINES 로만 온다: 한 번 넘친 글은 넘친 채로 둔다
            onTextLayout={(e) => {
              if (!message.deleted && !fold.overflows && e.nativeEvent.lines.length > MAX_LINES) {
                setFoldState({ ...fold, overflows: true });
              }
            }}
          >
            {message.deleted
              ? text
              : parts.map((part, i) =>
                  part.kind === 'link' ? (
                    <Text
                      key={i}
                      className="underline"
                      accessibilityRole="link"
                      suppressHighlighting={false}
                      onPress={() => openLink(part.value)}
                    >
                      {part.value}
                    </Text>
                  ) : (
                    part.value
                  ),
                )}
            {edited && !collapsed && <Text className={editedClass}>{` ${t('chat.edited')}`}</Text>}
          </Text>
          {collapsed && (
            <LinearGradient
              colors={[`${fadeColor}00`, fadeColor]}
              pointerEvents="none"
              style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 36 * fontScale }}
            />
          )}
        </View>
      )}
      {/* 접힌 동안엔 글 끝의 (수정됨)이 잘려 나간다: 따로 보인다 */}
      {edited && collapsed && <Text className={cx(editedClass, textClass, 'self-end')}>{t('chat.edited')}</Text>}
      {!files && fold.overflows && (
        // 말풍선(VoiceOver 요소 하나) 안이라 따로 닿지 않는다: 같은 동작이 말풍선의 접근성 동작에도 있다
        // 말풍선 안쪽 여백(px-4, 아래 py-2.5)까지 버튼이 덮는다: 누르는 곳이 글 줄과 겹치지 않고 말풍선 폭 전체다
        <Pressable
          className="-mx-4 -mb-2.5 flex-row items-center justify-center gap-1 py-3 active:opacity-60"
          accessibilityRole="button"
          accessibilityState={{ expanded: fold.expanded }}
          onPress={handleToggleFold}
        >
          <Text className={cx('text-sm font-bold', textClass)}>{foldLabel}</Text>
          <View style={fold.expanded ? { transform: [{ rotate: '180deg' }] } : undefined}>
            {/* bold 글씨 옆이라 선을 굵게 한다 */}
            <Icon
              name="chevronDown"
              size={16 * fontScale}
              color={mine ? colors.onAccent : colors.content}
              strokeWidth={3}
            />
          </View>
        </Pressable>
      )}
    </Pressable>
  );

  return (
    <View
      className={cx(
        'max-w-full flex-row items-end gap-1.5',
        mine && 'flex-row-reverse',
        message.pending && 'opacity-60',
      )}
    >
      {previewUrl ? (
        // 카드는 말풍선 바로 아래: 안 읽은 수·시간은 둘을 묶은 열 옆에 그대로 남는다
        <View className={cx('min-w-0 shrink gap-1', mine ? 'items-end' : 'items-start')}>
          {bubble}
          <LinkPreviewCard key={previewUrl} url={previewUrl} pending={message.pending} onOpen={openLink} />
        </View>
      ) : (
        bubble
      )}
      {message.failed ? (
        <View className={cx('flex-none', mine ? 'items-end' : 'items-start')}>
          <Text className="text-error dark:text-error-dark text-xs">{t('chat.sendFailed')}</Text>
          <Pressable
            className="active:opacity-60"
            hitSlop={14}
            accessibilityRole="button"
            onPress={() => onRetry(message)}
          >
            <Text className="text-content dark:text-content-dark text-xs font-semibold underline">
              {t('chat.retry')}
            </Text>
          </Pressable>
        </View>
      ) : (
        // 사용자 메시지는 늘 자리를 둔다: 마지막 사람이 읽어 숫자가 사라져도 말풍선 폭이 바뀌지 않게
        (showTime || message.senderId !== null) && (
          <View className={cx('min-w-3.5 flex-none', mine ? 'items-end' : 'items-start')}>
            {unread > 0 && (
              <Text
                className="text-content dark:text-content-dark text-xs font-semibold tabular-nums"
                accessibilityLabel={t('chat.unreadBy', { count: unread })}
              >
                {unread}
              </Text>
            )}
            {showTime && (
              <Text
                className={cx(
                  'text-xs tabular-nums',
                  message.pending ? 'text-content dark:text-content-dark' : 'text-muted dark:text-muted-dark',
                )}
              >
                {shownTime}
              </Text>
            )}
          </View>
        )
      )}
    </View>
  );
}
