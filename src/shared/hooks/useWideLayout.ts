import { useWindowDimensions } from 'react-native';

import { isWideWidth } from '@/utils/layout';

/** Whether the window is wide enough for the desktop-like layout; changes live on rotation and Split View. */
export default function useWideLayout(): boolean {
  return isWideWidth(useWindowDimensions().width);
}
