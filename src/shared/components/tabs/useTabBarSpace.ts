import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_BOTTOM_MIN, TAB_BAR_HEIGHT } from '@/shared/components/tabs/FloatingTabBar';
import useWideLayout from '@/shared/hooks/useWideLayout';

// 탭 바와 마지막 내용 사이에 두는 간격
const GAP = 12;

/** 떠 있는 탭 바에 내용이 가려지지 않도록 화면 아래에 비워 둘 높이 */
export default function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  // 넓은 화면에는 탭 바가 없다: 사이드바 목록과 카드 안 화면은 마지막 간격만 둔다
  const wide = useWideLayout();
  if (wide) return GAP;

  return Math.max(insets.bottom, TAB_BAR_BOTTOM_MIN) + TAB_BAR_HEIGHT + GAP;
}
