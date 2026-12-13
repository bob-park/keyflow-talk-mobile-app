import { useEffect, useRef, useState } from 'react';

import { Pressable, TextInput, View } from 'react-native';

import { useQuery } from '@tanstack/react-query';

import { sendTyping } from '@/domain/chat/apis/chat';
import type { ChatMessage, LocalFile } from '@/domain/chat/apis/chat.dto';
import AttachmentPicker from '@/domain/chat/components/AttachmentPicker';
import ReplyBar, { EditBar } from '@/domain/chat/components/ReplyBar';
import { useSendFiles } from '@/domain/chat/queries/attachments';
import { membersQuery } from '@/domain/chat/queries/members';
import { useSendMessage, useUpdateMessage } from '@/domain/chat/queries/messages';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';
import { createTypingSender } from '@/utils/typing';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

// 14px/20 본문 6줄 + 위아래 여백: 넘으면 입력 안에서 스크롤한다
const INPUT_MAX_HEIGHT = 6 * 20 + 12;

interface ComposerProps {
  roomId: string;
  /** 수정 중인 내 메시지: 입력에 본문을 채우고 보내기가 저장이 된다 */
  editing?: ChatMessage;
}

/** 데스크톱 Composer: 둥근 카드 안에 여러 줄 입력, 아래 줄 왼쪽 첨부 · 오른쪽 전송 */
export default function Composer({ roomId, editing }: Readonly<ComposerProps>) {
  // ref
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // 입력 중 알림은 내 멤버 id 로 보낸다
  const memberIdRef = useRef<string | undefined>(undefined);

  // state
  const [editText, setEditText] = useState<string>('');
  // 방마다 하나: 실패는 버린다(힌트일 뿐이고, 방을 나온 직후의 `false` 는 거절돼도 괜찮다)
  const [typing] = useState(() => {
    let sentAs: string | undefined;
    return createTypingSender((on) => {
      if (on) sentAs = memberIdRef.current;
      if (sentAs) sendTyping(roomId, sentAs, on).catch(() => undefined);
    });
  });

  // store
  const myId = useStore((s) => s.userinfo)?.sub ?? '';
  // 방마다 스토어에 둔다: 방을 나갔다 와도 이어서 쓴다
  const draft = useStore((s) => s.drafts[roomId] ?? '');
  const setDraft = useStore((s) => s.setDraft);
  const reply = useStore((s) => s.replies[roomId]);
  const setReply = useStore((s) => s.setReply);
  const setEditing = useStore((s) => s.setEditing);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();

  // queries
  const { send } = useSendMessage(roomId);
  const { send: sendFiles } = useSendFiles(roomId);
  const { update } = useUpdateMessage(roomId);
  const { data: members } = useQuery(membersQuery(roomId));

  memberIdRef.current = members?.find((m) => m.userId === myId && m.leftAt === null)?.id;
  const text = editing ? editText : draft;
  const canSend = text.trim().length > 0;

  // useEffect
  // 방을 나가면 입력 중 표시를 끝낸다
  useEffect(() => () => typing.stop(), [typing]);

  const editingId = editing?.id;
  useEffect(() => {
    if (!editingId) return;
    setEditText(editing?.contents ?? '');
    inputRef.current?.focus();
  }, [editingId]);

  const replyId = reply?.id;
  useEffect(() => {
    if (replyId) inputRef.current?.focus();
  }, [replyId]);

  // handle
  const handleChange = (value: string) => {
    if (editing) {
      setEditText(value);
      return;
    }
    setDraft(roomId, value);
    // 실제 입력만: 방을 열며 되살린 초안은 입력 중이 아니다
    typing.input(value);
  };

  const handleSubmit = () => {
    const contents = text.trim();
    if (!contents) return;
    if (editing) {
      if (contents === editing.contents) setEditing(null);
      else update(editing, contents, { onSuccess: () => setEditing(null) });
      return;
    }
    // 보내기는 실패해도 거부하지 않는다(말풍선이 실패를 보인다)
    send(contents, reply ?? null).catch(() => undefined);
    if (reply) setReply(roomId, null);
    typing.stop();
    setDraft(roomId, '');
  };

  const handlePick = (files: LocalFile[]) => {
    sendFiles(files, reply ?? null);
    if (reply) setReply(roomId, null);
  };

  return (
    <View
      className="border-divider dark:border-divider-dark bg-surface dark:bg-surface-dark mx-3 mt-1.5 rounded-[24px] border"
      style={{ boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)' }}
    >
      {editing ? (
        <EditBar
          title={t('chat.editMessage')}
          body={editing.contents ?? ''}
          cancelLabel={t('chat.cancelEdit')}
          closeColor={colors.muted}
          onCancel={() => setEditing(null)}
        />
      ) : (
        reply && <ReplyBar reply={reply} onCancel={() => setReply(roomId, null)} />
      )}
      <TextInput
        ref={inputRef}
        className="text-content dark:text-content-dark mx-4 pt-2.5 pb-1 text-sm leading-5"
        style={{ maxHeight: INPUT_MAX_HEIGHT }}
        value={text}
        multiline
        placeholder={t('chat.messagePlaceholder')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={editing ? t('chat.editMessage') : t('chat.messagePlaceholder')}
        onChangeText={handleChange}
      />
      <View className="flex-row items-center px-1.5 pb-1.5">
        {/* 수정 중에는 첨부할 수 없다 */}
        {!editing && <AttachmentPicker onPick={handlePick} />}
        <Pressable
          className={cx(
            'bg-accent dark:bg-accent-dark ml-auto size-10 items-center justify-center rounded-full active:opacity-70',
            !canSend && 'opacity-40',
          )}
          hitSlop={2}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={editing ? t('chat.edit') : t('chat.send')}
          accessibilityState={{ disabled: !canSend }}
          onPress={handleSubmit}
        >
          <Icon name="send" size={16} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}
