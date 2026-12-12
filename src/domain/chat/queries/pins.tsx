import { useStore } from '@/shared/store/rootStore';

/** The rooms pinned on this device, newest pin first. Kept in the store (persisted), not on the server. */
export function usePinnedRoomIds(): string[] {
  return useStore((s) => s.pinnedRoomIds);
}

export function useSetRoomPinned(): (roomId: string, pinned: boolean) => void {
  return useStore((s) => s.setRoomPinned);
}
