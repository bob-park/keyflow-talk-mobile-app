import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { Attachment } from '@/domain/chat/apis/chat.dto';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { fileBadge, formatBytes, uploadPercent } from '@/utils/attachments';
import type { BadgeKind } from '@/utils/attachments';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

export const BADGE_BG: Record<BadgeKind, string> = {
  pdf: 'bg-error-muted dark:bg-error-muted-dark',
  sheet: 'bg-success-muted dark:bg-success-muted-dark',
  archive: 'bg-warning-muted dark:bg-warning-muted-dark',
  video: 'bg-info-muted dark:bg-info-muted-dark',
  other: 'bg-accent-muted dark:bg-accent-muted-dark',
};

export const BADGE_TEXT: Record<BadgeKind, string> = {
  pdf: 'text-error-text dark:text-error-text-dark',
  sheet: 'text-success-text dark:text-success-text-dark',
  archive: 'text-warning-text dark:text-warning-text-dark',
  video: 'text-info-text dark:text-info-text-dark',
  other: 'text-content-secondary dark:text-content-dark',
};

interface FileRowProps {
  attachment: Attachment;
  /** The sender's progress while it uploads. */
  progress?: { sent: number; total: number };
  /** Downloading for the share sheet. */
  busy?: boolean;
  /** Only a COMPLETED file can be shared. */
  onShare?: (attachment: Attachment) => void;
  /** The message's long-press menu. */
  onLongPress?: () => void;
}

/** A file: badge, name, size (or upload progress), and a share button once it is uploaded. */
export default function FileRow({ attachment: a, progress, busy, onShare, onLongPress }: Readonly<FileRowProps>) {
  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();

  const badge = fileBadge(a.originalFilename);
  const done = a.status === 'COMPLETED';
  const percent = uploadPercent(progress);
  const size = formatBytes(a.fileSize || progress?.total || 0);
  const detail = done ? size : percent === null ? t('chat.uploading') : `${percent}%`;

  return (
    <Pressable
      className="border-divider dark:border-divider-dark bg-surface dark:bg-surface-dark rounded-element w-[240px] max-w-full flex-row items-center gap-3 overflow-hidden border p-2.5 active:opacity-70"
      disabled={(!done || !onShare || busy) && !onLongPress}
      accessibilityRole="button"
      accessibilityLabel={
        done
          ? t('chat.shareFile', { name: a.originalFilename, size })
          : t('chat.uploadingFile', { name: a.originalFilename })
      }
      accessibilityState={{ disabled: !done, busy }}
      accessibilityValue={!done && percent !== null ? { min: 0, max: 100, now: percent } : undefined}
      onPress={() => done && !busy && onShare?.(a)}
      onLongPress={onLongPress}
      accessibilityActions={onLongPress ? [{ name: 'longpress', label: t('chat.messageActions') }] : undefined}
      onAccessibilityAction={onLongPress}
    >
      <View className={cx('rounded-inner min-h-10 min-w-10 items-center justify-center', BADGE_BG[badge.kind])}>
        <Text className={cx('text-xs font-bold', BADGE_TEXT[badge.kind])}>{badge.label}</Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-content dark:text-content-dark text-sm" numberOfLines={1} ellipsizeMode="middle">
          {a.originalFilename}
        </Text>
        <Text className="text-muted dark:text-muted-dark text-xs tabular-nums">{detail}</Text>
      </View>
      {done ? (
        busy ? (
          <ActivityIndicator size="small" />
        ) : (
          <Icon name="download" size={18} color={colors.muted} />
        )
      ) : (
        <ActivityIndicator size="small" />
      )}
      {!done && percent !== null && (
        <View
          className="bg-accent dark:bg-accent-dark absolute bottom-0 left-0 h-0.5"
          style={{ width: `${percent}%` }}
        />
      )}
    </Pressable>
  );
}
