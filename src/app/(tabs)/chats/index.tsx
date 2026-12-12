import { useEffect, useMemo, useState } from 'react';

import { ActivityIndicator, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRouter } from 'expo-router';

import RoomActionsSheet from '@/domain/chat/components/RoomActionsSheet';
import RoomItem from '@/domain/chat/components/RoomItem';
import { useRooms } from '@/domain/chat/queries/rooms';
import Icon from '@/shared/components/icons/Icon';
import SectionHead from '@/shared/components/section/SectionHead';
import useTabBarSpace from '@/shared/components/tabs/useTabBarSpace';
import type { TimeDict } from '@/utils/relativeTime';
import { roomListRows } from '@/utils/rooms';
import type { RoomRow, RoomView } from '@/utils/rooms';

import { FlashList } from '@shopify/flash-list';
import { HTTPError } from 'ky';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

const SEARCH_DEBOUNCE_MS = 300;
// 상대 시간("n분 전")을 새로 그리는 간격
const NOW_TICK_MS = 60_000;

export default function Chats() {
  // state
  const [query, setQuery] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionsFor, setActionsFor] = useState<RoomView | null>(null);

  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();

  // queries
  const { rooms, isLoading, error, hasMore, isLoadingMore, loadMore, refresh } = useRooms(title);

  // Icon 은 색 값을 받는다: --color-content / --color-muted 와 같은 값
  const isDark = colorScheme === 'dark';
  const contentColor = isDark ? '#ffffff' : '#000000';
  const mutedColor = isDark ? '#9e9e9e' : '#6a6a6a';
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

  const handleOpenRoom = (view: RoomView) =>
    router.push({ pathname: '/chats/[roomId]', params: { roomId: view.room.id } });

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

  // memorize
  const time = useMemo<TimeDict>(
    () => ({
      justNow: t('time.justNow'),
      minutesAgo: (n) => t('time.minutesAgo', { n }),
      hoursAgo: (n) => t('time.hoursAgo', { n }),
      daysAgo: (n) => t('time.daysAgo', { n }),
      weekdays: t('time.weekdays', { returnObjects: true }) as string[],
    }),
    [t],
  );

  return (
    <View className="flex-1" style={{ paddingTop: insets.top }}>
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
            <Icon name="messagePlus" size={18} color={contentColor} />
          </View>
        </Pressable>
      </View>

      <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-element mx-4 mt-1 mb-1 h-10 flex-row items-center gap-2 px-3">
        <Icon name="search" size={15} color={mutedColor} />
        <TextInput
          className="text-content dark:text-content-dark flex-1 text-sm"
          value={query}
          placeholder={t('chat.searchRooms')}
          placeholderTextColor={mutedColor}
          accessibilityLabel={t('chat.searchRooms')}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setQuery}
        />
      </View>

      <FlashList<RoomRow>
        data={rows}
        keyExtractor={(row) => (row.kind === 'room' ? row.view.room.id : `section:${row.id}`)}
        getItemType={(row) => row.kind}
        renderItem={({ item }) =>
          item.kind === 'section' ? (
            <SectionHead label={item.id === 'pinned' ? t('chat.pinnedSection') : t('chat.chatsSection')} />
          ) : (
            <RoomItem view={item.view} now={now} time={time} onPress={handleOpenRoom} onLongPress={setActionsFor} />
          )
        }
        extraData={{ now, time }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabBarSpace }}
        keyboardDismissMode="on-drag"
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
