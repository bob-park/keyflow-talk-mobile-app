import { Text, TouchableOpacity, View } from 'react-native';

import { useRouter } from 'expo-router';

export default function NotFound() {
  // hooks
  const router = useRouter();

  return (
    <View className="flex size-full flex-col items-center justify-center">
      <Text className="text-content dark:text-content-dark">Not Found</Text>

      <TouchableOpacity className="mt-20 w-32 rounded-2xl" onPress={() => router.back()}>
        <Text className="text-accent dark:text-accent-dark text-2xl">Go to Back</Text>
      </TouchableOpacity>
    </View>
  );
}
