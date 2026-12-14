import { useLocalSearchParams, useRouter } from 'expo-router';

import MembersPanel from '@/domain/chat/components/MembersPanel';
import useWideLayout from '@/shared/hooks/useWideLayout';

/** 방 멤버 화면. 좁은 화면은 밀려 들어오는 화면, 넓은 화면은 가운데 카드 모달(chats/_layout) */
export default function RoomMembers() {
  // hooks
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const router = useRouter();
  const wide = useWideLayout();

  // handle
  const handleBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/chats/[roomId]', params: { roomId } });

  return <MembersPanel roomId={roomId} onBack={handleBack} closeIcon={wide} />;
}
