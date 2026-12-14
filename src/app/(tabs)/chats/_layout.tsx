import { View } from 'react-native';

import { Stack } from 'expo-router';

import useWideLayout from '@/shared/hooks/useWideLayout';

export default function ChatsLayout() {
  // hooks
  const wide = useWideLayout();

  return (
    <View className="bg-surface dark:bg-surface-dark flex size-full">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="viewer"
          options={{ presentation: 'transparentModal', animation: 'fade', statusBarStyle: 'light' }}
        />
        {/* 넓은 화면은 멤버를 가운데 카드 모달로 띄운다: 대화 폭이 바뀌지 않아 스크롤이 그대로다 */}
        <Stack.Screen name="[roomId]/members" options={{ presentation: wide ? 'formSheet' : 'card' }} />
      </Stack>
    </View>
  );
}
