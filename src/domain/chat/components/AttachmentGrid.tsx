import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Image } from 'expo-image';

import type { Attachment } from '@/domain/chat/apis/chat.dto';
import { BADGE_BG, BADGE_TEXT } from '@/domain/chat/components/FileRow';
import useVideoPreview from '@/domain/chat/hooks/useVideoPreview';
import Icon from '@/shared/components/icons/Icon';
import { fileBadge, gridLayout, uploadPercent } from '@/utils/attachments';
import { formatDuration, viewerMedia } from '@/utils/viewer';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

interface AttachmentGridProps {
  /** Photos and videos in registration order, uploading ones too. */
  media: Attachment[];
  /** Tiles held for media the message promises but hasn't registered yet. */
  placeholders: number;
  /** The picked file's own uri, shown under a draft's uploading tile. */
  localUriOf: (a: Attachment) => string | undefined;
  progressOf: (a: Attachment) => { sent: number; total: number } | undefined;
  /** `index` is the place in `viewerMedia`. */
  onOpen: (index: number) => void;
  onLongPress?: () => void;
}

/** A video tile's first frame under a play button, its length in the corner; the file badge when no frame comes. */
function VideoPreview({ a, play }: Readonly<{ a: Attachment; play: boolean }>) {
  // hooks
  const { thumbnail, duration, failed } = useVideoPreview(a);

  if (failed) {
    const badge = fileBadge(a.originalFilename);
    return (
      <View className={cx('rounded-inner min-h-10 min-w-10 items-center justify-center', BADGE_BG[badge.kind])}>
        <Text className={cx('text-xs font-bold', BADGE_TEXT[badge.kind])}>{badge.label}</Text>
      </View>
    );
  }

  return (
    <>
      {thumbnail && (
        <Image
          source={thumbnail}
          contentFit="cover"
          transition={150}
          recyclingKey={a.id}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />
      )}
      {play && (
        <View className="size-11 items-center justify-center rounded-full bg-black/40">
          <Icon name="play" size={20} color="#ffffff" />
        </View>
      )}
      {duration !== null && (
        <View className="absolute right-1.5 bottom-1.5 rounded-full bg-black/50 px-1.5">
          <Text className="text-xs font-semibold text-white tabular-nums">{formatDuration(duration)}</Text>
        </View>
      )}
    </>
  );
}

/**
 * One photo or video in a 240×180 frame; more in a 2-column grid of 120pt tiles (a third spans both columns), `+N` on the 4th.
 * Uploading and promised items take their tile from the start, so the grid has its final size at once.
 */
export default function AttachmentGrid({
  media,
  placeholders,
  localUriOf,
  progressOf,
  onOpen,
  onLongPress,
}: Readonly<AttachmentGridProps>) {
  // hooks
  const { t } = useTranslation();

  const tiles: (Attachment | null)[] = [...media, ...Array.from({ length: placeholders }, () => null)];
  const { shown, extra } = gridLayout(tiles.length);
  const single = tiles.length === 1;
  const completed = viewerMedia(media);

  return (
    <View className={cx('rounded-element overflow-hidden', !single && 'w-[243px] flex-row flex-wrap gap-[3px]')}>
      {tiles.slice(0, shown).map((a, i) => {
        const more = i === shown - 1 && extra > 0;
        const done = a?.status === 'COMPLETED';
        const video = a?.type === 'VIDEO';
        // A video file is no image: an uploading one shows the spinner alone.
        const uri = a && !video ? (a.downloadUrl ?? localUriOf(a)) : undefined;
        const percent = a && !done ? uploadPercent(progressOf(a)) : null;
        return (
          <Pressable
            key={a?.id ?? `slot-${i}`}
            className={cx(
              'bg-bubble-in dark:bg-bubble-in-dark items-center justify-center overflow-hidden active:opacity-80',
              single ? 'h-[180px] w-[240px]' : shown === 3 && i === 2 ? 'h-[120px] w-[243px]' : 'size-[120px]',
            )}
            // Not `disabled`: an uploading tile still takes a long press for the message menu.
            disabled={!done && !onLongPress}
            accessibilityRole={done ? 'imagebutton' : 'image'}
            accessibilityLabel={
              !a
                ? t('chat.loadingAttachments')
                : !done
                  ? t('chat.uploadingFile', { name: a.originalFilename })
                  : more
                    ? t(video ? 'chat.openVideoMore' : 'chat.openPhotoMore', { name: a.originalFilename, n: extra })
                    : t(video ? 'chat.openVideo' : 'chat.openPhoto', { name: a.originalFilename })
            }
            onPress={() => a && done && onOpen(completed.indexOf(a))}
            onLongPress={onLongPress}
            accessibilityActions={onLongPress ? [{ name: 'longpress', label: t('chat.messageActions') }] : undefined}
            onAccessibilityAction={onLongPress}
          >
            {uri && (
              <Image
                // The URL changes with every fetch; the id keeps one cached copy. Drafts' tmp ids would clash, so not theirs.
                source={{ uri, cacheKey: a?.downloadUrl ? a.id : undefined }}
                contentFit="cover"
                transition={150}
                // FlashList reuses rows: don't leave another message's photo behind
                recyclingKey={a?.id}
                style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: done ? 1 : 0.5 }}
              />
            )}
            {a && done && video && <VideoPreview a={a} play={!more} />}
            {a && !done && (
              <View className="items-center gap-1">
                <ActivityIndicator />
                {percent !== null && (
                  <Text className="text-content dark:text-content-dark text-xs font-semibold tabular-nums">
                    {percent}%
                  </Text>
                )}
              </View>
            )}
            {more && (
              <View className="absolute inset-0 items-center justify-center bg-black/50">
                <Text className="text-base font-bold text-white">+{extra}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
