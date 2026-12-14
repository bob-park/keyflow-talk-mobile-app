import { useLocalSearchParams, useRouter } from 'expo-router';

import MembersPanel from '@/domain/chat/components/MembersPanel';

/** 좁은 화면의 방 멤버 화면. 넓은 화면은 방 화면 안의 옆 패널로 같은 목록을 연다 */
export default function RoomMembers() {
  // hooks
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const router = useRouter();

  // handle
  const handleBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/chats/[roomId]', params: { roomId } });

  return <MembersPanel roomId={roomId} onBack={handleBack} />;
}
