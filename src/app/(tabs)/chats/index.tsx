import RoomEmptyPane from '@/domain/chat/components/RoomEmptyPane';
import RoomListPane from '@/domain/chat/components/RoomListPane';
import useWideLayout from '@/shared/hooks/useWideLayout';

/** 채팅 탭 첫 화면: 좁은 화면은 방 목록, 넓은 화면은 목록이 사이드바에 있으니 안내만 */
export default function Chats() {
  // hooks
  const wide = useWideLayout();

  return wide ? <RoomEmptyPane /> : <RoomListPane />;
}
