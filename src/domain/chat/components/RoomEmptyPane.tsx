import { Text, View } from 'react-native';

import ChatMascot from '@/domain/chat/components/ChatMascot';

import { useTranslation } from 'react-i18next';

/** 넓은 화면에서 방을 고르지 않았을 때 오른쪽 카드에 보이는 안내: 마스코트와 문구(데스크탑과 같다) */
export default function RoomEmptyPane() {
  // hooks
  const { t } = useTranslation();

  return (
    <View className="bg-surface dark:bg-surface-dark flex-1 items-center justify-center gap-3.5 p-6">
      <ChatMascot />
      <Text className="text-muted dark:text-muted-dark text-center text-sm">{t('chat.noRoomSelected')}</Text>
    </View>
  );
}
