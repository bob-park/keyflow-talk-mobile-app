import { useEffect, useRef } from 'react';

import * as Notifications from 'expo-notifications';
import { useRouter, useSegments } from 'expo-router';

import { openRoom } from '@/domain/chat/navigation';
import { pushRoomId } from '@/utils/push';

/** Mount once, in the signed-in area: a tapped push opens its room, also when the tap launched the app. */
export default function usePushRedirect() {
  // hooks
  const router = useRouter();
  const segments: string[] = useSegments();

  // ref
  // The listener is set up once; it reads the screen as of each tap.
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;

  // useEffect
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const roomId = pushRoomId(response.notification.request.content.data);
      if (!roomId) return;
      openRoom(router, roomId, segmentsRef.current);
      // A later mount (sign out and back in) must not open it again.
      Notifications.clearLastNotificationResponse();
    };

    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);

    return () => subscription.remove();
  }, [router]);
}
