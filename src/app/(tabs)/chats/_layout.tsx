import { View } from 'react-native';

import { Stack } from 'expo-router';

export default function ChatsLayout() {
  return (
    <View className="bg-surface dark:bg-surface-dark flex size-full">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="viewer"
          options={{ presentation: 'transparentModal', animation: 'fade', statusBarStyle: 'light' }}
        />
      </Stack>
    </View>
  );
}
