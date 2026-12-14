import { useEffect, useRef } from 'react';

import { useLocalSearchParams, useRouter } from 'expo-router';

import MembersPanel from '@/domain/chat/components/MembersPanel';
import useWideLayout from '@/shared/hooks/useWideLayout';

/** 방 멤버 화면. 좁은 화면은 밀려 들어오는 화면, 넓은 화면은 가운데 카드 모달(chats/_layout) */
export default function RoomMembers() {
  // hooks
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const router = useRouter();
  const wide = useWideLayout();

  // ref
  const openedWideRef = useRef<boolean>(wide);

  // useEffect
  // 넓은 화면은 모달, 좁은 화면은 밀려 들어오는 화면이다: 연 채로 회전해 모양이 바뀌면 어색하게 옮겨지니 닫는다
  useEffect(() => {
    if (wide !== openedWideRef.current) handleBack();
  }, [wide]);

  // handle
  const handleBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/chats/[roomId]', params: { roomId } });

  return <MembersPanel roomId={roomId} onBack={handleBack} closeIcon={wide} />;
}
