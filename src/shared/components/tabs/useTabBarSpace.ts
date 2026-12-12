import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_BOTTOM_MIN, TAB_BAR_HEIGHT } from '@/shared/components/tabs/FloatingTabBar';

// 탭 바와 마지막 내용 사이에 두는 간격
const GAP = 12;

/** 떠 있는 탭 바에 내용이 가려지지 않도록 화면 아래에 비워 둘 높이 */
export default function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();

  return Math.max(insets.bottom, TAB_BAR_BOTTOM_MIN) + TAB_BAR_HEIGHT + GAP;
}
