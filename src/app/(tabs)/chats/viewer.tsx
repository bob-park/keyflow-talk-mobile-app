import { useState } from 'react';

import { FlatList, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import ViewerOverlay from '@/domain/chat/components/ViewerOverlay';
import { useMessageDetail } from '@/domain/chat/queries/attachments';
import { parseServerDate } from '@/utils/relativeTime';
import { viewerMedia } from '@/utils/viewer';

/** A FILE message's photos and videos full screen, swiped sideways; pinch to zoom (iOS ScrollView zoom), tap to hide the overlay. */
export default function AttachmentViewer() {
  // hooks
  const { roomId, messageId, index } = useLocalSearchParams<{ roomId: string; messageId: string; index: string }>();
  const router = useRouter();
  const { width, height } = useWindowDimensions();

  // state
  const start = Number(index) || 0;
  const [current, setCurrent] = useState<number>(start);
  const [visible, setVisible] = useState<boolean>(true);

  // queries
  const { message } = useMessageDetail(roomId, messageId, true);

  // The same list the grid's index counts in. Videos get a blank page until the viewer plays them.
  const media = viewerMedia(message?.attachments ?? []);

  // handle
  const handleClose = () => (router.canGoBack() ? router.back() : router.replace('/chats'));

  // One tap shows or hides the overlay; any movement fails it, so swiping and pinching never toggle.
  const tap = useTapGesture({
    numberOfTaps: 1,
    maxDistance: 10,
    runOnJS: true,
    onActivate: () => setVisible((v) => !v),
  });

  return (
    <View className="flex-1 bg-black">
      <StatusBar style="light" />
      <GestureDetector gesture={tap}>
        <View className="flex-1">
          <FlatList
            data={media}
            keyExtractor={(a) => a.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(start, Math.max(media.length - 1, 0))}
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
                {item.type === 'IMAGE' && (
                  <Image
                    source={{ uri: item.downloadUrl ?? undefined, cacheKey: item.id }}
                    contentFit="contain"
                    style={{ width, height }}
                    accessibilityLabel={item.originalFilename}
                  />
                )}
              </ScrollView>
            )}
          />
        </View>
      </GestureDetector>
      <ViewerOverlay
        senderId={message?.senderId ?? undefined}
        sentAt={message && parseServerDate(message.createdDate)}
        filename={media[current]?.originalFilename ?? ''}
        index={current}
        total={media.length}
        visible={visible}
        onClose={handleClose}
      />
    </View>
  );
}
