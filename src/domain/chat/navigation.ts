import type { useRouter } from 'expo-router';

import { useStore } from '@/shared/store/rootStore';

/**
 * Opens a room from outside the chats list (a toast, a push). A room already open is taken off first (with its
 * members, invite or viewer screens), so the new room replaces it and back goes to the list.
 */
export function openRoom(router: ReturnType<typeof useRouter>, roomId: string) {
  // 다른 탭(설정)을 보는 중이어도 열린 방은 채팅 탭 스택에 있다: 걷어 내야 새 방이 그 위에 쌓이지 않는다
  if (useStore.getState().selectedRoomId) router.dismissTo('/chats');
  router.push({ pathname: '/chats/[roomId]', params: { roomId } }, { dangerouslySingular: true });
}
