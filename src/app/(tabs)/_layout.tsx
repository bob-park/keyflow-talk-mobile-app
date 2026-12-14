import { useIconBadge } from '@/domain/chat/queries/members';
import useChatEvents from '@/domain/chat/queries/realtime';
import usePushRedirect from '@/domain/notifications/hooks/usePushRedirect';
import JsTabs from '@/shared/components/tabs/JsTabs';
import { tabBadgeCount } from '@/utils/push';

export default function TabLayout() {
  // Mounted once in the signed-in area: the realtime socket lives as long as this layout.
  useChatEvents();
  const unread = useIconBadge();
  usePushRedirect();

  return <JsTabs chatsBadge={tabBadgeCount(unread)} />;
}
