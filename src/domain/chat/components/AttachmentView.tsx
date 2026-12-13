import { useMemo } from 'react';

import { ActivityIndicator, View } from 'react-native';

import { useRouter } from 'expo-router';

import type { Attachment, ChatMessage } from '@/domain/chat/apis/chat.dto';
import AttachmentGrid from '@/domain/chat/components/AttachmentGrid';
import FileRow from '@/domain/chat/components/FileRow';
import { useMessageDetail, useShareAttachment } from '@/domain/chat/queries/attachments';
import { useStore } from '@/shared/store/rootStore';
import { isUrlExpired, missingSlots, progressFor, splitAttachments } from '@/utils/attachments';
import type { UploadProgressMap } from '@/utils/attachments';
import { compareMessageId } from '@/utils/messages';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

const NO_PROGRESS: UploadProgressMap = {};

/**
 * A FILE message's body: photo grid, then file rows (videos too). Server messages load their attachments with
 * `useMessageDetail`; an optimistic draft shows its own, over the picked files.
 */
interface AttachmentViewProps {
  message: ChatMessage;
  mine: boolean;
  /** The message's long-press menu: the tiles and rows take the touch, so they pass a long press on. */
  onLongPress?: () => void;
}

export default function AttachmentView({ message, mine, onLongPress }: Readonly<AttachmentViewProps>) {
  // store
  const clientId = message.metadata?.clientId ?? '';
  const progress = useStore((s) => s.uploads[clientId] ?? NO_PROGRESS);

  // hooks
  const { t } = useTranslation();
  const router = useRouter();

  // queries
  const draft = message.id.startsWith('tmp-');
  const { message: detail, fetchedAt, refetch } = useMessageDetail(message.roomId, message.id, !draft);
  const { share, sharingId } = useShareAttachment(message.roomId);

  const source = draft ? message : detail;

  // memorize
  // Registration order, which is also the order of a draft's items.
  const ordered = useMemo(
    () => [...(source?.attachments ?? [])].sort((a, b) => compareMessageId(a.id, b.id)),
    [source],
  );
  const { images, files } = useMemo(() => {
    const split = splitAttachments(ordered);
    return {
      images: split.media.filter((a) => a.type === 'IMAGE'),
      files: [...split.media.filter((a) => a.type === 'VIDEO'), ...split.files],
    };
  }, [ordered]);

  // shortcut: places are checked against the render time; an idle room keeps a cut-off upload's places until it re-renders.
  const slots = missingSlots(source ?? message, ordered, source ? Date.now() : null);

  // handle
  const progressOf = (a: Attachment) => progressFor(progress, a, ordered.indexOf(a), draft);
  const localUriOf = (a: Attachment) => (draft ? message.localFiles?.[ordered.indexOf(a)]?.uri : undefined);

  const handleOpen = (index: number) => {
    // The viewer reads the same detail: renew its URLs first when they are about to expire.
    if (isUrlExpired(fetchedAt, Date.now())) refetch().catch(() => undefined);
    router.push({ pathname: '/chats/viewer', params: { roomId: message.roomId, messageId: message.id, index } });
  };

  if (!source && slots.media + slots.files === 0) {
    return (
      <View
        className="rounded-element bg-bubble-in dark:bg-bubble-in-dark h-20 w-[240px] items-center justify-center"
        accessibilityLabel={t('chat.loadingAttachments')}
      >
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View className={cx('max-w-full gap-1', mine ? 'items-end' : 'items-start')}>
      {images.length + slots.media > 0 && (
        <AttachmentGrid
          images={images}
          placeholders={slots.media}
          localUriOf={localUriOf}
          progressOf={progressOf}
          onOpen={handleOpen}
          onLongPress={onLongPress}
        />
      )}
      {files.map((a) => (
        <FileRow
          key={a.id}
          attachment={a}
          progress={progressOf(a)}
          busy={sharingId === a.id}
          onShare={share}
          onLongPress={onLongPress}
        />
      ))}
      {Array.from({ length: slots.files }, (_, i) => (
        <View
          key={`slot-${i}`}
          className="rounded-element bg-bubble-in dark:bg-bubble-in-dark h-[62px] w-[240px]"
          accessibilityLabel={t('chat.loadingAttachments')}
        />
      ))}
    </View>
  );
}
