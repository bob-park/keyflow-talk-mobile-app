import { useEffect, useRef, useState } from 'react';

import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRouter, useSegments } from 'expo-router';
import { useScrollToTop } from 'expo-router/react-navigation';

import RoomActionsSheet from '@/domain/chat/components/RoomActionsSheet';
import RoomItem from '@/domain/chat/components/RoomItem';
import { openRoom } from '@/domain/chat/navigation';
import { useRooms } from '@/domain/chat/queries/rooms';
import Icon from '@/shared/components/icons/Icon';
import SectionHead from '@/shared/components/section/SectionHead';
import useTabBarSpace from '@/shared/components/tabs/useTabBarSpace';
import useIconColors from '@/shared/hooks/useIconColors';
import useTimeDict from '@/shared/hooks/useTimeDict';
import useWideLayout from '@/shared/hooks/useWideLayout';
import { useStore } from '@/shared/store/rootStore';
import { isWindowed } from '@/utils/layout';
import { roomListRows } from '@/utils/rooms';
import type { RoomRow, RoomView } from '@/utils/rooms';

import { FlashList } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { HTTPError } from 'ky';
import { useTranslation } from 'react-i18next';

const SEARCH_DEBOUNCE_MS = 300;
// iPadOS 창 버튼(●●●)이 차지하는 위쪽 높이
const WINDOW_CONTROLS_HEIGHT = 28;
// 상대 시간("n분 전")을 새로 그리는 간격
const NOW_TICK_MS = 60_000;

/**
 * 방 목록 화면의 본문: 제목·새 방 버튼, 검색, 고정됨/대화방 구역, 방 줄, 방 메뉴 시트. 좁은 화면에서는 채팅 탭 첫 화면,
 * 넓은 화면에서는 사이드바가 쓴다. 넓은 화면에서는 열린 방을 표시하고, 다른 방을 누르면 열린 방 자리를 바꾼다
 */
export default function RoomListPane() {
  // state
  const [title, setTitle] = useState<string>(() => useStore.getState().roomSearch.trim());
  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionsFor, setActionsFor] = useState<RoomView | null>(null);

  // store
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const query = useStore((s) => s.roomSearch);
  const setQuery = useStore((s) => s.setRoomSearch);

  // ref
  // 밀어서 연 줄은 한 번에 하나만
  const openRowRef = useRef<SwipeableMethods | null>(null);
  const listRef = useRef<FlashListRef<RoomRow>>(null);
  // 채팅 탭을 다시 누르면 맨 위로. FlashList 의 scrollToTop 은 그냥 부르면 움직임 없이 건너뛰어서 감싼다
  const scrollTopRef = useRef({ scrollToTop: () => listRef.current?.scrollToTop({ animated: true }) });

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const time = useTimeDict();
  const wide = useWideLayout();
  const windowSize = useWindowDimensions();
  const windowed = wide && isWindowed(windowSize, Dimensions.get('screen'));
  const segments: string[] = useSegments();
  const chatsShown = wide && segments.includes('chats');
  useScrollToTop(scrollTopRef);

  // queries
  const { rooms, isLoading, error, hasMore, isLoadingMore, loadMore, refresh } = useRooms(title);

  // 검색 결과는 고정됨/대화방으로 나누지 않는다
  const rows = roomListRows(rooms, title === '');

  // useEffect
  useEffect(() => {
    const id = setTimeout(() => setTitle(query.trim()), SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), NOW_TICK_MS);

    return () => clearInterval(id);
  }, []);

  // handle
  const handleRefresh = () => {
    setRefreshing(true);
    refresh().finally(() => setRefreshing(false));
  };

  const handleEndReached = () => {
    // 실패한 페이지는 끝에 머무는 동안 다시 부르지 않는다. 다음 새로고침이 오류를 지운다
    if (hasMore && !isLoadingMore && !error) loadMore();
  };

  const handleSwipeOpen = (row: SwipeableMethods) => {
    if (openRowRef.current !== row) openRowRef.current?.close();
    openRowRef.current = row;
  };

  const handleSwipeClose = (row: SwipeableMethods) => {
    if (openRowRef.current === row) openRowRef.current = null;
  };

  // 빠르게 두 번 눌러도 같은 방은 스택에 하나만 남긴다. 넓은 화면에서는 열린 방 자리를 바꾸고,
  // 넓은 화면에서 열린 방을 다시 누르면 닫는다(오른쪽은 안내로 돌아간다)
  const handleOpenRoom = (view: RoomView) => {
    if (!wide) {
      router.push({ pathname: '/chats/[roomId]', params: { roomId: view.room.id } }, { dangerouslySingular: true });
    } else if (view.room.id === selectedRoomId && segments.includes('chats')) {
      router.dismissTo('/chats');
    } else {
      openRoom(router, view.room.id);
    }
  };

  const renderEmpty = () => {
    if (isLoading) return <ActivityIndicator className="mt-10" />;
    if (error) {
      return (
        <View className="items-center gap-3 p-6" accessibilityRole="alert">
          <Text className="text-error-text dark:text-error-text-dark text-center text-sm">
            {error instanceof HTTPError ? t('chat.serverError') : t('chat.networkError')}
          </Text>
          <Pressable
            className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
            accessibilityRole="button"
            onPress={handleRefresh}
          >
            <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">{t('chat.tryAgain')}</Text>
          </Pressable>
        </View>
      );
    }
    if (title) {
      return <Text className="text-muted dark:text-muted-dark p-6 text-center text-sm">{t('chat.noMatches')}</Text>;
    }
    return (
      <View className="items-center gap-3 p-6">
        <Text className="text-muted dark:text-muted-dark text-center text-sm">{t('chat.emptyRooms')}</Text>
        <Pressable
          className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
          accessibilityRole="button"
          onPress={() => router.push('/chats/new')}
        >
          <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">{t('chat.newRoom')}</Text>
        </Pressable>
      </View>
    );
  };

  return (
    // iPadOS 창(화면보다 작은 창)은 왼쪽 위에 창 버튼이 겹친다: 그 아래로 제목을 내린다. 전체 화면에는 버튼이 없다
    <View className="flex-1" style={{ paddingTop: insets.top + (windowed ? WINDOW_CONTROLS_HEIGHT : 0) }}>
      <View className="flex-row items-center justify-between pr-2 pl-4">
        <Text className="text-content dark:text-content-dark text-xl font-semibold" accessibilityRole="header">
          {t('tabs.chats')}
        </Text>
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.newRoom')}
          onPress={() => router.push('/chats/new')}
        >
          <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-element size-9 items-center justify-center">
            <Icon name="messagePlus" size={18} color={colors.content} />
          </View>
        </Pressable>
      </View>

      <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-element mx-4 mt-1 mb-1 min-h-10 flex-row items-center gap-2 px-3">
        <Icon name="search" size={15} color={colors.muted} />
        <TextInput
          className="text-content dark:text-content-dark flex-1 text-sm"
          value={query}
          placeholder={t('chat.searchRooms')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t('chat.searchRooms')}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setQuery}
        />
      </View>

      <FlashList<RoomRow>
        ref={listRef}
        data={rows}
        keyExtractor={(row) => (row.kind === 'room' ? row.view.room.id : `section:${row.id}`)}
        getItemType={(row) => row.kind}
        renderItem={({ item }) =>
          item.kind === 'section' ? (
            <View className="px-4">
              <SectionHead label={item.id === 'pinned' ? t('chat.pinnedSection') : t('chat.chatsSection')} />
            </View>
          ) : (
            // FlashList 는 줄을 다른 방에 다시 쓴다: 열린 채로 넘어가지 않게 방마다 새로 만든다.
            // reset() 은 탭 제스처·오른쪽 진행값을 되돌리지 않아 다음 누르기를 삼킬 수 있다
            <RoomItem
              key={item.view.room.id}
              view={item.view}
              // 설정을 보는 동안에는 열린 방을 표시하지 않는다: 오른쪽에 보이는 것이 그 방이 아니다
              selected={chatsShown && item.view.room.id === selectedRoomId}
              now={now}
              time={time}
              onPress={handleOpenRoom}
              onLongPress={setActionsFor}
              onSwipeOpen={handleSwipeOpen}
              onSwipeClose={handleSwipeClose}
            />
          )
        }
        extraData={{ now, time, selectedRoomId, chatsShown }}
        // 줄을 밀면 드러나는 버튼 영역이 화면 끝까지 닿게 좌우 여백은 각 줄이 갖는다
        contentContainerStyle={{ paddingBottom: tabBarSpace }}
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={() => openRowRef.current?.close()}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        onEndReached={handleEndReached}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={isLoadingMore ? <ActivityIndicator className="my-3" /> : null}
      />

      {actionsFor && <RoomActionsSheet view={actionsFor} onClose={() => setActionsFor(null)} />}
    </View>
  );
}
