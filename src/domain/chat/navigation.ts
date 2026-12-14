import type { useRouter } from 'expo-router';

import { useStore } from '@/shared/store/rootStore';

/**
 * Opens a room from outside the chats list (a toast, a push). A room already open is taken off first (with its
 * members, invite or viewer screens), so the new room replaces it and back goes to the list.
 */
export function openRoom(router: ReturnType<typeof useRouter>, roomId: string, segments: string[]) {
  if (useStore.getState().selectedRoomId && segments.includes('chats')) router.dismissTo('/chats');
  router.push({ pathname: '/chats/[roomId]', params: { roomId } }, { dangerouslySingular: true });
}
