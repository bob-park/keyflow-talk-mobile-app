import { useRef } from 'react';

import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Constants from 'expo-constants';
import { useScrollToTop } from 'expo-router/react-navigation';

import FontSizeOptions from '@/domain/settings/components/FontSizeOptions';
import LanguageOptions from '@/domain/settings/components/LanguageOptions';
import ProfileCard from '@/domain/settings/components/ProfileCard';
import ThemeOptions from '@/domain/settings/components/ThemeOptions';
import SectionHead from '@/shared/components/section/SectionHead';
import useTabBarSpace from '@/shared/components/tabs/useTabBarSpace';

import { useTranslation } from 'react-i18next';

export default function Settings() {
  // ref
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // hooks
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  // 설정 탭을 다시 누르면 맨 위로
  useScrollToTop(scrollRef);

  return (
    <View className="bg-body dark:bg-body-dark flex-1" style={{ paddingTop: insets.top }}>
      {/* 채팅 탭 머리줄과 같은 높이(버튼 size-11)로 두어 제목 위치를 맞춘다 */}
      <View className="min-h-11 justify-center px-4">
        <Text className="text-content dark:text-content-dark text-xl font-semibold" accessibilityRole="header">
          {t('tabs.settings')}
        </Text>
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerClassName="gap-3 px-4 pt-1"
        contentContainerStyle={{ paddingBottom: tabBarSpace }}
        alwaysBounceVertical={false}
      >
        <ProfileCard />

        <SectionHead label={t('settings.theme')} />
        <ThemeOptions />

        <SectionHead label={t('settings.language')} />
        <LanguageOptions />

        <SectionHead label={t('settings.fontSize')} />
        <FontSizeOptions />

        <View className="bg-surface dark:bg-surface-dark rounded-container flex-row items-center justify-between p-4">
          <Text className="text-content dark:text-content-dark text-base">{t('settings.version')}</Text>
          <Text className="text-content-secondary dark:text-content-secondary-dark text-base">
            {Constants.expoConfig?.version}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
