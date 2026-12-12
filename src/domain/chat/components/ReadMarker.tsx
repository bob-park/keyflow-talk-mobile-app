import { Text, View } from 'react-native';

import { useTranslation } from 'react-i18next';

/** 안 읽은 메시지가 있는 방을 열었을 때 첫 안 읽은 메시지 위의 "여기까지 읽었습니다" 선 */
export default function ReadMarker() {
  // hooks
  const { t } = useTranslation();

  return (
    <View className="flex-row items-center gap-2.5 py-2" accessible accessibilityLabel={t('chat.readUpTo')}>
      <View className="bg-accent/50 dark:bg-accent-dark/50 h-px flex-1" />
      <Text className="text-accent dark:text-accent-dark text-xs font-semibold">{t('chat.readUpTo')}</Text>
      <View className="bg-accent/50 dark:bg-accent-dark/50 h-px flex-1" />
    </View>
  );
}
