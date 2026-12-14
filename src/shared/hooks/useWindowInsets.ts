import { createContext, useContext } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

/**
 * The window's real safe-area insets. The wide layout zeroes insets inside its card (screens there already sit clear of
 * the edges); anything that still covers the whole window from inside the card (a `Modal` sheet) or measures against
 * the window (keyboard avoidance) reads the real ones here. `null` outside the wide layout.
 */
export const WindowInsetsContext = createContext<EdgeInsets | null>(null);

export default function useWindowInsets(): EdgeInsets {
  const local = useSafeAreaInsets();
  return useContext(WindowInsetsContext) ?? local;
}
