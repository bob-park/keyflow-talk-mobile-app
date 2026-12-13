import { useCallback, useEffect, useState } from 'react';

import { FlatList, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import ViewerOverlay from '@/domain/chat/components/ViewerOverlay';
import ViewerVideo from '@/domain/chat/components/ViewerVideo';
import { abortDownloads, useMessageDetail, useShareAttachment } from '@/domain/chat/queries/attachments';
import { useStore } from '@/shared/store/rootStore';
import { parseServerDate } from '@/utils/relativeTime';
import { shouldDismiss, viewerMedia } from '@/utils/viewer';

const VIEWER_SCOPE = 'viewer';

/** A FILE message's photos and videos full screen, swiped sideways; pinch to zoom photos (iOS ScrollView zoom), tap to hide the overlay, drag down to close. */
export default function AttachmentViewer() {
  // hooks
  const { roomId, messageId, index } = useLocalSearchParams<{ roomId: string; messageId: string; index: string }>();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // state
  const start = Number(index) || 0;
  const [current, setCurrent] = useState<number>(start);
  const [visible, setVisible] = useState<boolean>(true);
  const [dragging, setDragging] = useState<boolean>(false);
  // Pages zoomed past 1, by attachment id; a zoomed page pans instead of closing.
  const [zoomed, setZoomed] = useState<Record<string, boolean>>({});
  // While a video's progress bar is dragged: no closing, no paging.
  const [scrubbing, setScrubbing] = useState<boolean>(false);

  // animation
  const translateY = useSharedValue(0);
  const backdrop = useSharedValue(1);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  // queries
  const { message } = useMessageDetail(roomId, messageId, true);
  const { share } = useShareAttachment(roomId, VIEWER_SCOPE);

  // The same list the grid's index counts in.
  const media = viewerMedia(message?.attachments ?? []);
  const item = media[current];
  // The store's download of the shown item, wherever it started (a file row of the room or this screen).
  const downloading = useStore((s) => (item ? s.downloads[item.id] : undefined));
  const controlsVisible = visible && !dragging;

  // useEffect
  // Closed mid-download: stop it, so its share sheet doesn't open over the room.
  useEffect(() => () => abortDownloads(VIEWER_SCOPE), []);

  // handle
  const handleClose = () => (router.canGoBack() ? router.back() : router.replace('/chats'));
  // 안정된 참조: 동영상의 자동 숨김 타이머가 뷰어가 다시 그려질 때마다 처음부터 세지 않게
  const hideOverlay = useCallback(() => setVisible(false), []);
  const showOverlay = useCallback(() => setVisible(true), []);

  // One tap shows or hides the overlay; any movement fails it, so swiping and pinching never toggle. Video play buttons block it.
  const tap = useTapGesture({
    numberOfTaps: 1,
    maxDistance: 10,
    runOnJS: true,
    onActivate: () => setVisible((v) => !v),
  });

  // A vertical drag moves the page and lets the chat room show through; sideways fails it so paging stays native.
  const pan = usePanGesture({
    enabled: !zoomed[item?.id ?? ''] && !scrubbing,
    activeOffsetY: [-10, 10],
    failOffsetX: [-10, 10],
    maxPointers: 1,
    onActivate: () => scheduleOnRN(setDragging, true),
    onUpdate: (e) => {
      translateY.value = e.translationY;
      backdrop.value = 1 - Math.min(Math.max(e.translationY, 0) / height, 1) * 0.8;
    },
    onDeactivate: (e) => {
      if (!e.canceled && shouldDismiss(e.translationY, e.velocityY, height)) {
        if (reduceMotion) {
          scheduleOnRN(handleClose);
          return;
        }
        translateY.value = withTiming(height, { duration: 200 });
        backdrop.value = withTiming(0, { duration: 200 }, (finished) => {
          if (finished) scheduleOnRN(handleClose);
        });
        return;
      }
      translateY.value = reduceMotion ? 0 : withSpring(0);
      backdrop.value = reduceMotion ? 1 : withSpring(1);
      scheduleOnRN(setDragging, false);
    },
  });

  // Whichever moves first wins: a still tap toggles the overlay, a vertical drag closes.
  const gesture = useCompetingGestures(pan, tap);

  return (
    <View className="flex-1">
      <StatusBar style="light" />
      {/* 화면은 투명하게 떠서, 이 검은 막이 옅어지면 뒤 채팅방이 비친다 */}
      <Animated.View className="absolute inset-0 bg-black" style={backdropStyle} />
      <GestureDetector gesture={gesture}>
        <Animated.View className="flex-1" style={contentStyle}>
          <FlatList
            data={media}
            keyExtractor={(a) => a.id}
            extraData={{ current, controlsVisible }}
            horizontal
            pagingEnabled
            scrollEnabled={!scrubbing}
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(start, Math.max(media.length - 1, 0))}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item, index: i }) =>
              item.type === 'VIDEO' ? (
                <ViewerVideo
                  attachment={item}
                  active={i === current}
                  preload={Math.abs(i - current) <= 1}
                  controlsVisible={controlsVisible}
                  scrubbing={scrubbing}
                  onScrubbingChange={setScrubbing}
                  onIdle={hideOverlay}
                  onShow={showOverlay}
                  overlayTap={tap}
                />
              ) : (
                <ScrollView
                  onScroll={(e) => {
                    const z = (e.nativeEvent.zoomScale ?? 1) > 1;
                    setZoomed((prev) => (!!prev[item.id] === z ? prev : { ...prev, [item.id]: z }));
                  }}
                  scrollEventThrottle={16}
                  alwaysBounceVertical={false}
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
              )
            }
          />
        </Animated.View>
      </GestureDetector>
      <ViewerOverlay
        senderId={message?.senderId ?? undefined}
        sentAt={message && parseServerDate(message.createdDate)}
        filename={item?.originalFilename ?? ''}
        index={current}
        total={media.length}
        visible={controlsVisible}
        sharing={!!downloading}
        onClose={handleClose}
        onShare={() => item && share(item)}
      />
    </View>
  );
}
