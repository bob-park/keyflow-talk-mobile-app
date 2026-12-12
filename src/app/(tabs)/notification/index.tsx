import { Text, View } from 'react-native';

export default function Notification() {
  return (
    <View className="bg-body dark:bg-body-dark flex size-full items-center justify-center">
      <Text className="text-content dark:text-content-dark">notification</Text>
    </View>
  );
}
