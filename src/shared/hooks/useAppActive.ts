import { useSyncExternalStore } from 'react';

import { AppState } from 'react-native';

function subscribe(onChange: () => void) {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

/** Whether the app is in the foreground (`AppState` is `'active'`): the mobile stand-in for a focused window. */
export default function useAppActive() {
  return useSyncExternalStore(subscribe, () => AppState.currentState === 'active');
}
