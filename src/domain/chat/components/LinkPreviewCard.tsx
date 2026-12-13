import { useState } from 'react';

import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { Image } from 'expo-image';

import { useLinkPreview } from '@/domain/chat/queries/linkPreview';
import useIconColors from '@/shared/hooks/useIconColors';
import { useFontScale } from '@/shared/providers/theme/ThemeProvider';
import { hostOf, siteInitial } from '@/utils/links';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

const IMAGE_HEIGHT = 130;
// text-sm · text-xs 의 기본 줄 높이(px). 글자 크기 설정만큼 커지므로 배율을 곱해 칸을 잡는다
const TITLE_LINE = 17.5;
const SMALL_LINE = 14;

/**
 * 말풍선 아래 링크 카드: 이미지, 제목, 설명, 사이트. 불러오는 중 · 이미지 없음(사이트 첫 글자) · 미리보기 없음(호스트와 URL)
 * 모두 같은 크기라 미리보기가 와도 목록이 움직이지 않는다.
 */
export default function LinkPreviewCard({
  url,
  pending,
  onOpen,
}: Readonly<{ url: string; pending?: boolean; onOpen: (url: string) => void }>) {
  // state
  const [imageFailed, setImageFailed] = useState(false);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  // 앱 글자 크기 설정과 OS 글자 크기(Text 의 allowFontScaling)가 함께 글자를 키운다
  const fontScale = useFontScale() * useWindowDimensions().fontScale;

  // queries
  const { preview, isLoading } = useLinkPreview(url);

  // handle
  const host = hostOf(url);
  const title = preview?.title ?? host;
  // 보내는 중인 줄은 60% 로 흐려져 muted 글자가 4.5:1 아래로 내려간다
  const secondary = pending ? 'text-content dark:text-content-dark' : 'text-muted dark:text-muted-dark';
  const descriptionHeight = Math.ceil(3 * SMALL_LINE * fontScale);
  // 이미지 + 테두리 2 + 위아래 여백 16 + 줄 사이 2·4 + 제목 1줄 + 설명 3줄 + 사이트 1줄
  const boxHeight = IMAGE_HEIGHT + 24 + Math.ceil((TITLE_LINE + SMALL_LINE) * fontScale) + descriptionHeight;
  const boxClass =
    'border-divider dark:border-divider-dark bg-surface dark:bg-surface-dark rounded-element w-[260px] max-w-full overflow-hidden border';

  if (isLoading) {
    return (
      <View className={boxClass} style={{ height: boxHeight }}>
        <View className="items-center justify-center gap-2" style={{ height: IMAGE_HEIGHT }}>
          <ActivityIndicator size="small" color={colors.content} />
          <Text className={cx('text-xs', secondary)}>{t('chat.linkPreviewLoading')}</Text>
        </View>
        <View className="gap-2 px-2.5 py-3" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View className="bg-bubble-in dark:bg-bubble-in-dark h-2.5 w-[70%] rounded-sm" />
          <View className="bg-bubble-in dark:bg-bubble-in-dark h-2.5 w-[92%] rounded-sm" />
          <View className="bg-bubble-in dark:bg-bubble-in-dark h-2.5 w-[40%] rounded-sm" />
        </View>
      </View>
    );
  }

  return (
    <Pressable
      className={cx(boxClass, 'active:opacity-70')}
      style={{ height: boxHeight }}
      accessibilityRole="link"
      accessibilityLabel={t('chat.linkPreview', { title, site: preview ? preview.siteName : url })}
      // 리다이렉트 끝 주소가 아니라 쓴 그대로의 링크: 세션 없이 받은 끝 주소는 로그인 화면일 수 있다
      onPress={() => onOpen(url)}
    >
      {preview?.imageUrl && !imageFailed ? (
        <Image
          style={{ width: '100%', height: IMAGE_HEIGHT }}
          source={{ uri: preview.imageUrl }}
          contentFit="cover"
          // 미리보기는 앱이 켜져 있는 동안만: 이미지도 디스크에 남기지 않는다
          cachePolicy="memory"
          accessible={false}
          accessibilityElementsHidden
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View
          className="bg-body dark:bg-body-dark items-center justify-center"
          style={{ height: IMAGE_HEIGHT }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text className="text-content dark:text-content-dark text-2xl font-bold">{siteInitial(url)}</Text>
        </View>
      )}
      <View className="px-2.5 py-2">
        <Text className="text-content dark:text-content-dark text-sm font-semibold" numberOfLines={1}>
          {title}
        </Text>
        {/* 설명이 없어도 자리는 남긴다. 미리보기가 없으면 URL 자체 */}
        <Text className={cx('mt-0.5 text-xs', secondary)} style={{ height: descriptionHeight }} numberOfLines={3}>
          {preview ? preview.description : url}
        </Text>
        <Text className={cx('mt-1 text-xs', secondary)} numberOfLines={1}>
          {preview?.siteName}
        </Text>
      </View>
    </Pressable>
  );
}
