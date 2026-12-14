import { Text, View } from 'react-native';

import { useTranslation } from 'react-i18next';

/** 넓은 화면에서 방을 고르지 않았을 때 오른쪽 카드에 보이는 안내 */
export default function RoomEmptyPane() {
  // hooks
  const { t } = useTranslation();

  return (
    <View className="flex-1 items-center justify-center p-6">
      <Text className="text-muted dark:text-muted-dark text-center text-sm">{t('chat.noRoomSelected')}</Text>
    </View>
  );
}
