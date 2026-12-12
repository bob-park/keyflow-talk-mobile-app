import { useState } from 'react';

import { FlatList, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useMessageDetail } from '@/domain/chat/queries/attachments';
import Icon from '@/shared/components/icons/Icon';
import { compareMessageId } from '@/utils/messages';

import { useTranslation } from 'react-i18next';

/** A FILE message's photos full screen, swiped sideways; pinch to zoom (iOS ScrollView zoom). */
export default function AttachmentViewer() {
  // hooks
  const { roomId, messageId, index } = useLocalSearchParams<{ roomId: string; messageId: string; index: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // state
  const start = Number(index) || 0;
  const [current, setCurrent] = useState<number>(start);

  // queries
  const { message } = useMessageDetail(roomId, messageId, true);

  // Registration order, as in the grid the index came from.
  const photos = (message?.attachments ?? [])
    .filter((a) => a.type === 'IMAGE' && a.status === 'COMPLETED')
    .sort((a, b) => compareMessageId(a.id, b.id));

  // handle
  const handleClose = () => (router.canGoBack() ? router.back() : router.replace('/chats'));

  return (
    <View className="flex-1 bg-black">
      <StatusBar style="light" />
      <FlatList
        data={photos}
        keyExtractor={(a) => a.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={Math.min(start, Math.max(photos.length - 1, 0))}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <ScrollView
            style={{ width, height }}
            contentContainerStyle={{ width, height }}
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image
              source={{ uri: item.downloadUrl ?? undefined, cacheKey: item.id }}
              contentFit="contain"
              style={{ width, height }}
              accessibilityLabel={item.originalFilename}
            />
          </ScrollView>
        )}
      />
      <View
        className="absolute inset-x-0 top-0 flex-row items-center justify-between px-3"
        style={{ paddingTop: insets.top + 4 }}
      >
        <Pressable
          className="size-11 items-center justify-center rounded-full bg-black/40 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.closeViewer')}
          onPress={handleClose}
        >
          <Icon name="close" size={20} color="#ffffff" />
        </Pressable>
        {photos.length > 1 && (
          <Text className="text-sm font-semibold text-white tabular-nums">
            {t('chat.photoPosition', { index: current + 1, total: photos.length })}
          </Text>
        )}
        <View className="size-11" />
      </View>
    </View>
  );
}
