import { useEffect, useState } from 'react';

import { Pressable, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { Attachment } from '@/domain/chat/apis/chat.dto';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';
import { downloadPercent, fileBadge, formatBytes, transferAmounts, uploadPercent } from '@/utils/attachments';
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

const FILL = 'bg-accent dark:bg-accent-dark h-full rounded-full';

/** A bar without a value: a 40% piece sweeps across, or stands still when motion is reduced. */
function Sweep() {
  // hooks
  const reduceMotion = useReducedMotion();
  const left = useSharedValue(0);

  // useEffect
  useEffect(() => {
    if (reduceMotion) {
      // Turned on mid-sweep: stop where the bar stands still.
      cancelAnimation(left);
      left.value = 0;
      return;
    }
    left.value = -40;
    left.value = withRepeat(withTiming(100, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1);

    return () => cancelAnimation(left);
  }, [left, reduceMotion]);

  // handle
  const style = useAnimatedStyle(() => ({ left: `${left.value}%` }));

  return <Animated.View className={cx(FILL, 'absolute w-2/5')} style={style} />;
}

/** A transfer's bar, the text column wide; `percent` of `null` sweeps. `label` names the file. */
function ProgressBar({ label, percent }: Readonly<{ label: string; percent: number | null }>) {
  return (
    // No value without a real one: that is how an indeterminate bar is announced.
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={percent === null ? undefined : { min: 0, max: 100, now: percent }}
      className="bg-accent/20 dark:bg-accent-dark/20 mt-1 h-[3px] overflow-hidden rounded-full"
    >
      {percent === null ? <Sweep /> : <View className={FILL} style={{ width: `${percent}%` }} />}
    </View>
  );
}

// Content color while it moves, as the desktop's: the line that changes is the one to read.
const STATUS = 'text-content dark:text-content-dark text-xs';

/**
 * "verb 45% · 1.2 MB / 3.0 MB" on one line when it fits; otherwise the numbers alone, as on the desktop: the verb is
 * measured off-screen and left out whole rather than cut mid-letter.
 */
function AmountsLine({ verb, amounts }: Readonly<{ verb: string; amounts: string }>) {
  // state
  const [widths, setWidths] = useState({ line: 0, verb: 0, amounts: 0 });

  // handle
  const measure = (key: keyof typeof widths) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setWidths((prev) => (prev[key] === w ? prev : { ...prev, [key]: w }));
  };
  const word = `${verb}\u00a0`;

  return (
    <View className="flex-row" onLayout={measure('line')}>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        className={cx(STATUS, 'absolute opacity-0')}
        numberOfLines={1}
        onLayout={measure('verb')}
      >
        {word}
      </Text>
      {/* 숫자도 보이지 않는 복사본으로 잰다: 보이는 숫자는 shrink 라 동사를 보이면 줄어들어, 그 폭으로 정하면 매 틱 결정이 뒤집힌다 */}
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        className={cx(STATUS, 'absolute tabular-nums opacity-0')}
        numberOfLines={1}
        onLayout={measure('amounts')}
      >
        {amounts}
      </Text>
      {widths.verb + widths.amounts <= widths.line && (
        <Text className={STATUS} numberOfLines={1}>
          {word}
        </Text>
      )}
      {/* 한 줄: 좁으면 "·" · "/" 앞뒤에서 줄이 꺾여 카드가 커졌다. 넘치면 데스크톱처럼 말줄임 */}
      <Text className={cx(STATUS, 'shrink tabular-nums')} numberOfLines={1}>
        {amounts}
      </Text>
    </View>
  );
}

interface FileRowProps {
  attachment: Attachment;
  /** The sender's progress while it uploads. */
  progress?: { sent: number; total: number };
  /** Only a COMPLETED file can be downloaded. */
  onDownload?: (attachment: Attachment) => void;
  onCancelDownload?: (attachment: Attachment) => void;
  /** The message's long-press menu. */
  onLongPress?: () => void;
}

/**
 * Badge, then name and size with a download button; while uploading or downloading, how far it is ("45% · 1.2 MB /
 * 3.0 MB") and a bar under it. A download's button cancels it; an upload has none. A tap on the row downloads too.
 */
export default function FileRow({
  attachment: a,
  progress,
  onDownload,
  onCancelDownload,
  onLongPress,
}: Readonly<FileRowProps>) {
  // store
  // Per id: one row re-renders as its download moves, and a recycled row reads its own attachment's.
  const download = useStore((s) => s.downloads[a.id]);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();

  const name = a.originalFilename;
  const badge = fileBadge(name);
  const done = a.status === 'COMPLETED';
  const uploading = !done;
  const moving = uploading || !!download;
  const percent = uploading ? uploadPercent(progress) : download ? downloadPercent(download) : null;
  const amounts = uploading
    ? progress && transferAmounts(progress.sent, progress.total)
    : download && transferAmounts(download.received, download.total);
  const verb = uploading ? t('chat.uploading') : t('chat.downloading');
  const action = uploading
    ? undefined
    : download
      ? onCancelDownload && { icon: 'close' as const, label: t('chat.cancelDownload', { name }), run: onCancelDownload }
      : onDownload && { icon: 'download' as const, label: t('chat.download', { name }), run: onDownload };

  return (
    // Not one accessible element: the bar and the button inside are reached on their own.
    <Pressable
      accessible={false}
      className="border-divider dark:border-divider-dark bg-surface dark:bg-surface-dark rounded-element min-h-[52px] w-[260px] max-w-full flex-row items-center gap-2.5 overflow-hidden border px-2.5 py-1.5 active:opacity-70"
      disabled={(!done || !!download || !onDownload) && !onLongPress}
      onPress={() => done && !download && onDownload?.(a)}
      onLongPress={onLongPress}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        className={cx('rounded-inner size-8 items-center justify-center', BADGE_BG[badge.kind])}
      >
        {/* 고정 크기 배지 안에 맞춘 글자라 앱·OS 글자 크기를 따르지 않는다: 커지면 이름 칸이 0 폭이 된다. 10.5 = 기본 text-xs */}
        <Text className={cx('font-bold', BADGE_TEXT[badge.kind])} style={{ fontSize: 10.5 }} allowFontScaling={false}>
          {badge.label}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <View
          accessible
          accessibilityLabel={`${name}, ${amounts ? `${verb} ${t('chat.progressAmounts', amounts)}` : moving ? verb : formatBytes(a.fileSize)}`}
          accessibilityActions={onLongPress ? [{ name: 'longpress', label: t('chat.messageActions') }] : undefined}
          onAccessibilityAction={onLongPress}
        >
          <Text
            className="text-content dark:text-content-dark text-xs font-semibold"
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {name}
          </Text>
          {amounts ? (
            <AmountsLine verb={verb} amounts={t('chat.progressAmounts', amounts)} />
          ) : (
            <Text className={cx(moving ? STATUS : 'text-muted dark:text-muted-dark text-xs', 'tabular-nums')}>
              {moving ? (uploading ? `${verb}…` : verb) : formatBytes(a.fileSize)}
            </Text>
          )}
        </View>
        {moving && (
          <ProgressBar
            label={uploading ? t('chat.uploadingFile', { name }) : t('chat.downloadingFile', { name })}
            percent={percent}
          />
        )}
      </View>
      {action && (
        // One button in one place, so focus stays on it as it turns from download into cancel.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          className="rounded-inner bg-accent-muted dark:bg-accent-muted-dark size-7 items-center justify-center active:opacity-70"
          onPress={() => action.run(a)}
        >
          <Icon name={action.icon} size={14} color={colors.content} />
        </Pressable>
      )}
    </Pressable>
  );
}
