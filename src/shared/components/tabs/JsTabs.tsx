import { Tabs } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import FloatingTabBar from '@/shared/components/tabs/FloatingTabBar';

import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

/** 아래에 떠 있는 탭 바를 쓰는 JS 탭. iPhone·iPad·Android 모두 같은 탭을 쓴다. */
export default function JsTabs() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: isDark ? '#1b1b1b' : '#f1f1f1',
        },
      }}
    >
      <Tabs.Screen
        name="chats"
        options={{
          title: t('tabs.chats'),
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? 'settings' : 'settings-outline'} size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
