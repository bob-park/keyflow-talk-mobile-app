import { useCallback, useEffect, useRef, useState } from 'react';

import { Alert, Keyboard, KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { ChatMessage } from '@/domain/chat/apis/chat.dto';
import Composer from '@/domain/chat/components/Composer';
import MessageActionsSheet from '@/domain/chat/components/MessageActionsSheet';
import MessageList from '@/domain/chat/components/MessageList';
import RoomActionsSheet from '@/domain/chat/components/RoomActionsSheet';
import RoomHeader from '@/domain/chat/components/RoomHeader';
import { CARD_MARGIN } from '@/domain/chat/components/WideShell';
import { abortDownloads } from '@/domain/chat/queries/attachments';
import { membersQuery, membersQueryKey } from '@/domain/chat/queries/members';
import { messagesQueryKey, useMessages } from '@/domain/chat/queries/messages';
import { useRooms } from '@/domain/chat/queries/rooms';
import useDismissRoomPushes from '@/domain/notifications/hooks/useDismissRoomPushes';
import useWideLayout from '@/shared/hooks/useWideLayout';
import useWindowInsets from '@/shared/hooks/useWindowInsets';
import { useStore } from '@/shared/store/rootStore';
import { activeMembers } from '@/utils/members';
import { isForbiddenOrGone } from '@/utils/messages';

import { useTranslation } from 'react-i18next';

export default function ChatRoom() {
  // ref
  const goneRef = useRef<boolean>(false);

  // state
  const [actionsFor, setActionsFor] = useState<ChatMessage | null>(null);
  const [keyboardShown, setKeyboardShown] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);

  // store
  const myId = useStore((s) => s.userinfo)?.sub;
  const selectRoom = useStore((s) => s.selectRoom);
  const editingId = useStore((s) => s.editingMessageId);
  const setEditing = useStore((s) => s.setEditing);

  // hooks
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const wide = useWideLayout();
  const windowInsets = useWindowInsets();
  useDismissRoomPushes(roomId);

  // queries
  const { rooms, settled } = useRooms('');
  const { data: members, error: membersError } = useQuery(membersQuery(roomId));
  // MessageList 와 같은 캐시: 수정 중인 메시지와 403/404 를 여기서도 본다
  const { pages, error: messagesError } = useMessages(roomId);

  const view = rooms.find((r) => r.room.id === roomId);
  // 강퇴·삭제된 방: 목록이 다 불러와졌는데 없거나, 방 조회가 403/404
  const gone = (settled && !view) || isForbiddenOrGone(membersError) || isForbiddenOrGone(messagesError);
  const editing = editingId ? pages.flat().find((m) => m.id === editingId) : undefined;

  // useEffect
  // 화면에 올 때마다 고른다: 토스트로 다른 방이 위에 쌓였다가 닫히면 이 방이 다시 열린 방이 된다
  useFocusEffect(
    useCallback(() => {
      selectRoom(roomId);
    }, [roomId, selectRoom]),
  );

  useEffect(() => {
    return () => {
      // 위에 쌓인 다른 방이 이미 골라졌으면 그대로 둔다
      if (useStore.getState().selectedRoomId === roomId) selectRoom(null);
      setEditing(null);
      // 방을 떠나면 받던 첨부를 멈춘다: 공유 시트가 다른 화면 위에 뜨지 않게
      abortDownloads(roomId);
      // 강퇴로 남은 403/404 캐시가 다시 초대된 뒤에도 방을 바로 닫게 하지 않도록 비운다
      if (goneRef.current) {
        queryClient.removeQueries({ queryKey: membersQueryKey(roomId) });
        queryClient.removeQueries({ queryKey: messagesQueryKey(roomId) });
      }
    };
  }, [roomId, selectRoom, setEditing, queryClient]);

  useEffect(() => {
    if (!gone || goneRef.current) return;
    goneRef.current = true;
    Alert.alert(t('chat.roomGone'));
    // 멤버·초대 화면이 위에 있어도 목록까지 돌아간다
    router.dismissTo('/chats');
  }, [gone]);

  useEffect(() => {
    // 키보드가 올라오면 홈 표시줄 여백은 필요 없다
    // Android 에는 keyboardWill* 이벤트가 없다
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardShown(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardShown(false));

    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // handle
  const handleBack = () => (router.canGoBack() ? router.back() : router.replace('/chats'));

  const handleGone = () => {
    // 내가 나가거나 지운 방이다: 사라진 방 알림을 띄우지 않는다
    goneRef.current = true;
    router.dismissTo('/chats');
  };

  return (
    <View className="bg-surface dark:bg-surface-dark flex-1">
      <RoomHeader
        title={view?.title ?? ''}
        memberCount={members ? activeMembers(members).length : undefined}
        // 넓은 화면은 사이드바에서 방을 바꾼다: 뒤로 가기가 없다. 멤버는 넓은 화면에서 모달로 뜬다(chats/_layout)
        onBack={wide ? undefined : handleBack}
        onMembers={() => router.push({ pathname: '/chats/[roomId]/members', params: { roomId } })}
        onMore={view?.me ? () => setMenuOpen(true) : undefined}
      />
      {/*
        목록 높이는 두고 목록·입력창을 키보드만큼 함께 올린다: 줄이면 스크롤 위치가 남아 최신 메시지가 가려진다.
        올라간 목록 윗부분은 머리줄 아래에서 잘린다.
      */}
      <KeyboardAvoidingView
        style={{ flex: 1, overflow: 'hidden' }}
        contentContainerStyle={{ flex: 1 }}
        // Android 도 edge-to-edge 라 adjustResize 로 창이 줄지 않는다: 같은 방식으로 올린다
        behavior="position"
        // 키보드 위치는 창 기준이다: 넓은 화면은 카드가 창 위쪽에서 떨어진 만큼 더한다
        keyboardVerticalOffset={wide ? windowInsets.top + CARD_MARGIN : 0}
      >
        <MessageList roomId={roomId} onActions={setActionsFor} />
        <View style={{ paddingBottom: keyboardShown ? 8 : Math.max(insets.bottom, 12) }}>
          <Composer roomId={roomId} editing={editing} />
        </View>
      </KeyboardAvoidingView>
      {actionsFor && (
        <MessageActionsSheet
          message={actionsFor}
          mine={actionsFor.senderId === myId}
          onClose={() => setActionsFor(null)}
        />
      )}
      {menuOpen && view && <RoomActionsSheet view={view} onClose={() => setMenuOpen(false)} onGone={handleGone} />}
    </View>
  );
}
