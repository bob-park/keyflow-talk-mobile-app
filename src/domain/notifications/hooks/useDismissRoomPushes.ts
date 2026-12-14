import { useEffect } from 'react';

import * as Notifications from 'expo-notifications';

import useAppActive from '@/shared/hooks/useAppActive';
import { pushRoomId } from '@/utils/push';

/** While the room is open and the app is in the foreground, its pushes leave the notification center. */
export default function useDismissRoomPushes(roomId: string) {
  // hooks
  const appActive = useAppActive();

  // useEffect
  useEffect(() => {
    if (!appActive) return;
    // A leftover notification is harmless, so failures are ignored.
    Notifications.getPresentedNotificationsAsync()
      .then((presented) =>
        Promise.all(
          presented
            .filter((n) => pushRoomId(n.request.content.data) === roomId)
            .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
        ),
      )
      .catch(() => {});
  }, [roomId, appActive]);
}
