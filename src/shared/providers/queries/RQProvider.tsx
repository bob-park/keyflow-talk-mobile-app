import { AppState } from 'react-native';
import { DevToolsBubble } from 'react-native-react-query-devtools';

import * as Clipboard from 'expo-clipboard';

import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';

// React Native has no window focus: coming back to the foreground is focus, for queries that opt into refetchOnWindowFocus.
focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener('change', (state) => handleFocus(state === 'active'));
  return () => subscription.remove();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retryOnMount: true,
      refetchOnReconnect: true,
      staleTime: 60 * 1_000,
      gcTime: 120 * 1_000,
    },
  },
});

export default function RQProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  // handle
  const handleCopy = async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {__DEV__ && <DevToolsBubble onCopy={handleCopy} queryClient={queryClient} />}
    </QueryClientProvider>
  );
}
