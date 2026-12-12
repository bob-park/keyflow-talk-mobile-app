import { View } from 'react-native';

import { Stack } from 'expo-router';

export default function ScheduleLayout() {
  return (
    <View className="bg-body dark:bg-body-dark flex size-full">
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
