import { useEffect, useMemo, useRef, useState } from 'react';

import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { ChatMember, ChatMessage } from '@/domain/chat/apis/chat.dto';
import MessageGroup from '@/domain/chat/components/MessageGroup';
import ReadMarker from '@/domain/chat/components/ReadMarker';
import TypingIndicator from '@/domain/chat/components/TypingIndicator';
import { useSendFiles, useUploadStates } from '@/domain/chat/queries/attachments';
import { membersQuery, membersQueryKey, useMarkRead } from '@/domain/chat/queries/members';
import { useMessages, useSendAttempts, useSendMessage } from '@/domain/chat/queries/messages';
import Icon from '@/shared/components/icons/Icon';
import SectionHead from '@/shared/components/section/SectionHead';
import useIconColors from '@/shared/hooks/useIconColors';
import useTimeDict from '@/shared/hooks/useTimeDict';
import { useStore } from '@/shared/store/rootStore';
import { markUploads } from '@/utils/attachments';
import { dayDividerLabel } from '@/utils/dayDivider';
import { groupMessages, messageRows } from '@/utils/groupMessages';
import type { MessageRow } from '@/utils/groupMessages';
import { compareMessageId, countNewSince, firstUnreadId, lastReadLoaded, withDrafts } from '@/utils/messages';
import { roomsIn } from '@/utils/rooms';
import type { RoomPages } from '@/utils/rooms';

import { FlashList } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { HTTPError } from 'ky';
import { useTranslation } from 'react-i18next';

// 상대 시간("n분 전")을 새로 그리는 간격
const NOW_TICK_MS = 60_000;
// 맨 아래에서 이만큼 안이면 맨 아래로 본다(읽음 처리, 새 메시지 따라가기)
const NEAR_BOTTOM_PX = 48;
// 화면 높이의 이 비율만큼 맨 위에 가까우면 이전 페이지를 부른다(FlashList 기본값과 같다)
const START_THRESHOLD = 0.2;

interface MessageListProps {
  roomId: string;
  onActions: (message: ChatMessage) => void;
}

/**
 * 아래부터 쌓이고, 맨 위에 닿으면 이전 페이지를 불러오며, 맨 아래에 있을 때만 새 메시지를 따라간다. 안 읽은 메시지가
 * 있던 방은 "여기까지 읽었습니다" 선을 보이고, 내가 보내거나 방을 나갈 때까지 그 자리에 둔다.
 */
export default function MessageList({ roomId, onActions }: Readonly<MessageListProps>) {
  // ref
  const listRef = useRef<FlashListRef<MessageRow>>(null);
  const newestIdRef = useRef<string | undefined>(undefined);
  // 이전 페이지가 붙은 뒤 아직 맨 위 근처를 벗어나지 않았다
  const landedAtStartRef = useRef<boolean>(false);

  // state
  const [now, setNow] = useState<Date>(() => new Date());
  const [atBottom, setAtBottom] = useState<boolean>(true);
  const [seenId, setSeenId] = useState<string | null>(null);
  // 방을 열었을 때의 첫 안 읽은 메시지. `undefined`: 아직 안 열림, `null`: 선 없음
  const [openedMarkerId, setOpenedMarkerId] = useState<string | null | undefined>(undefined);

  // store
  const myId = useStore((s) => s.userinfo)?.sub ?? '';

  // hooks
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const time = useTimeDict();
  const colors = useIconColors();
  const queryClient = useQueryClient();

  // queries
  // 방을 연 순간 내가 읽은 위치: `useMarkRead` 가 옮기기 전에 한 번 잡는다. 두 캐시 중 더 앞선 값
  const [lastReadId] = useState<string | null>(() => {
    const fromMembers = queryClient
      .getQueryData<ChatMember[]>(membersQueryKey(roomId))
      ?.find((m) => m.userId === myId && m.leftAt === null)?.lastReadMessageId;
    const fromRoom = queryClient
      .getQueriesData<RoomPages>({ queryKey: ['chat', 'rooms'] })
      .flatMap(([, data]) => roomsIn(data))
      .find((r) => r.id === roomId)?.members?.[0]?.lastReadMessageId;
    if (!fromMembers || !fromRoom) return fromMembers ?? fromRoom ?? null;
    return compareMessageId(fromMembers, fromRoom) >= 0 ? fromMembers : fromRoom;
  });
  const { pages, isLoading, error, hasMore, isLoadingMore, loadMore, refetch } = useMessages(roomId);
  const { retry } = useSendMessage(roomId);
  const { retry: retryFiles } = useSendFiles(roomId);
  const attempts = useSendAttempts(roomId);
  const uploadStates = useUploadStates(roomId);
  useMarkRead(roomId, myId, seenId);
  // 방을 열 때마다 새로: 구독 전에 일어난 읽음은 이벤트가 오지 않았다
  const { data: members } = useQuery({ ...membersQuery(roomId), refetchOnMount: 'always' });

  // memorize
  const ascending = useMemo(
    () => markUploads(withDrafts(pages.flat().reverse(), attempts), uploadStates),
    [pages, attempts, uploadStates],
  );
  // 방이 열릴 때까지는 불러온 만큼을 따르고, 열린 뒤엔 그 자리에 둔다
  const markerId =
    openedMarkerId !== undefined
      ? openedMarkerId
      : lastReadId !== null && (!hasMore || lastReadLoaded(ascending, lastReadId))
        ? firstUnreadId(ascending, lastReadId, myId)
        : null;
  const rows = useMemo(() => messageRows(groupMessages(ascending, myId, markerId)), [ascending, myId, markerId]);
  const stickyHeaderIndices = useMemo(() => rows.flatMap((row, i) => (row.kind === 'divider' ? [i] : [])), [rows]);

  const newest = ascending[ascending.length - 1];
  // `seenId` 는 맨 아래를 떠나는 순간 멈춘다: 그 뒤에 온 남의 메시지가 새 메시지다
  const newCount = atBottom ? 0 : countNewSince(ascending, seenId, myId);

  // useEffect
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), NOW_TICK_MS);

    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isLoading && openedMarkerId === undefined) setOpenedMarkerId(markerId);
  }, [isLoading]);

  useEffect(() => {
    if (atBottom) setSeenId(newest?.id ?? null);
  }, [atBottom, newest?.id]);

  // 맨 위에 멈춘 채 같은 날 이전 페이지가 붙으면 FlashList 가 날짜 줄을 붙잡아 위치를 못 옮기고 onStartReached 도 다시 안
  // 부른다: 그때는 다음 스크롤에서 직접 부른다
  useEffect(() => {
    if (pages.length > 1) landedAtStartRef.current = true;
  }, [pages.length]);

  // 내가 보내면 맨 아래로 가고 "여기까지 읽었습니다" 선을 지운다
  useEffect(() => {
    if (newest && newest.id !== newestIdRef.current && newestIdRef.current !== undefined && newest.senderId === myId) {
      setOpenedMarkerId(null);
      listRef.current?.scrollToEnd({ animated: !reduceMotion });
    }
    newestIdRef.current = newest?.id;
  }, [newest, myId]);

  // handle
  const handleStartReached = () => {
    // 맨 위 근처에 닿을 때 불린다(onStartReached 와 handleScroll): 실패한 페이지는 아래로 갔다 오면 다시 부른다. `error` 는 데이터가 있으면 안 지워져 막지 않는다
    if (hasMore && !isLoadingMore) loadMore().catch(() => undefined);
  };

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    setAtBottom(contentSize.height - layoutMeasurement.height - contentOffset.y < NEAR_BOTTOM_PX);
    if (contentOffset.y > START_THRESHOLD * layoutMeasurement.height) {
      landedAtStartRef.current = false;
    } else if (landedAtStartRef.current) {
      landedAtStartRef.current = false;
      handleStartReached();
    }
  };

  const handleScrollToBottom = () => listRef.current?.scrollToEnd({ animated: !reduceMotion });

  // 입력 중 줄이 생기거나 커지면 맨 아래를 보던 때만 끝까지 내린다: 이전 메시지를 읽는 중이면 그대로 둔다
  const handleTypingShown = () => {
    if (atBottom) listRef.current?.scrollToEnd({ animated: !reduceMotion });
  };

  // shortcut: 불러온 메시지 안에서만 원본을 찾는다; 데스크톱처럼 이전 페이지를 더 불러 찾으려면 그때 추가한다

  const handleRetry = (m: ChatMessage) => (m.type === 'FILE' ? retryFiles(m) : retry(m));

  const handleJump = (messageId: string) => {
    const index = rows.findIndex((row) => row.kind === 'group' && row.group.messages.some((m) => m.id === messageId));
    if (index === -1) {
      Alert.alert(t('chat.originalNotFound'));
      return;
    }
    listRef.current?.scrollToIndex({ index, animated: !reduceMotion, viewPosition: 0.5 }).catch(() => undefined);
  };

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (error && pages.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-6" accessibilityRole="alert">
        <Text className="text-error-text dark:text-error-text-dark text-center text-sm">
          {error instanceof HTTPError ? t('chat.serverError') : t('chat.networkError')}
        </Text>
        <Pressable
          className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
          accessibilityRole="button"
          onPress={() => refetch().catch(() => undefined)}
        >
          <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">{t('chat.tryAgain')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <FlashList<MessageRow>
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        stickyHeaderIndices={stickyHeaderIndices}
        // 좌우 여백은 행마다 준다: 붙은 날짜 구분선은 content 여백 밖에 그려진다
        renderItem={({ item }) => {
          if (item.kind === 'divider') {
            return (
              <View className="bg-surface dark:bg-surface-dark px-4">
                <SectionHead label={dayDividerLabel(item.date, time.weekdays)} />
              </View>
            );
          }
          if (item.kind === 'marker') {
            return (
              <View className="px-4">
                <ReadMarker />
              </View>
            );
          }
          return (
            <View className="px-4">
              <MessageGroup
                group={item.group}
                now={now}
                time={time}
                members={members}
                onRetry={handleRetry}
                onJump={handleJump}
                onActions={onActions}
              />
            </View>
          );
        }}
        extraData={{ now, time, members }}
        maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
        contentContainerStyle={{ paddingBottom: 8 }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={100}
        onScroll={handleScroll}
        onStartReached={handleStartReached}
        onStartReachedThreshold={START_THRESHOLD}
        ListHeaderComponent={isLoadingMore ? <ActivityIndicator className="my-2" /> : null}
        ListEmptyComponent={
          <Text className="text-muted dark:text-muted-dark p-6 text-center text-sm">{t('chat.noMessages')}</Text>
        }
        ListFooterComponent={
          <View className="px-4">
            <TypingIndicator roomId={roomId} onShown={handleTypingShown} />
          </View>
        }
      />
      {/* 위로 올려 읽는 중일 때만: 새 메시지가 오면 같은 자리에서 알약으로 바뀐다. translate 대신 감싼 줄로 가운데 둔다(글자 배율 변수를 막지 않게) */}
      {!atBottom && (
        <View className="absolute inset-x-0 bottom-3 items-center" pointerEvents="box-none">
          {newCount === 0 ? (
            <Animated.View
              key="button"
              entering={reduceMotion ? undefined : FadeIn}
              exiting={reduceMotion ? undefined : FadeOut}
            >
              <Pressable
                className="bg-surface dark:bg-surface-dark border-divider dark:border-divider-dark size-9 items-center justify-center rounded-full border active:opacity-70"
                style={{ boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)' }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('chat.scrollToBottom')}
                onPress={handleScrollToBottom}
              >
                <Icon name="chevronDown" color={colors.content} />
              </Pressable>
            </Animated.View>
          ) : (
            <Animated.View
              key="pill"
              entering={reduceMotion ? undefined : FadeIn}
              exiting={reduceMotion ? undefined : FadeOut}
            >
              <Pressable
                className="bg-accent dark:bg-accent-dark flex-row items-center gap-1 rounded-full px-3 py-1.5 active:opacity-70"
                style={{ boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)' }}
                hitSlop={8}
                accessibilityRole="button"
                onPress={handleScrollToBottom}
              >
                <Text className="text-on-accent dark:text-on-accent-dark text-xs font-semibold">
                  {t('chat.newMessages', { count: newCount })}
                </Text>
                <Icon name="chevronDown" size={14} color={colors.onAccent} />
              </Pressable>
            </Animated.View>
          )}
        </View>
      )}
    </View>
  );
}
