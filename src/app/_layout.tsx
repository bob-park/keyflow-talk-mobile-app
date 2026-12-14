import { useContext } from 'react';

import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/app/global.css';
import usePhonePortraitLock from '@/shared/hooks/usePhonePortraitLock';
import AnimateAppLoader from '@/shared/loaders/app/AnimateAppLoader';
import AuthProvider, { AuthContext } from '@/shared/providers/auth/AuthProvider';
import I18nProvider from '@/shared/providers/i18n/I18nProvider';
import NotificationProvider from '@/shared/providers/notification/NotificationProvider';
import RQProvider from '@/shared/providers/queries/RQProvider';
import ThemeProvider from '@/shared/providers/theme/ThemeProvider';

import { useColorScheme } from 'nativewind';

import './global.css';

export { ErrorBoundary } from 'expo-router';

const RootStackLayout = () => {
  // context
  const { isLoggedIn } = useContext(AuthContext);

  // hooks
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  usePhonePortraitLock();

  const isDark = colorScheme === 'dark';
  // 모든 (중첩) 스택의 화면 배경이 이 테마를 칠한다. 없으면 react-navigation 기본(밝은) 테마가 깔린다
  const navigationTheme = isDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: '#1b1b1b' } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: '#f1f1f1' } };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      {/* 화면마다 위 · 아래만 피한다: 좌우 안전 영역(가로 화면, 상태 표시가 옆에 있는 기기)은 여기서 한 번에 띄운다 */}
      <View
        className="bg-body dark:bg-body-dark flex-1"
        style={{ paddingLeft: insets.left, paddingRight: insets.right }}
      >
        {/* Android 용. 'auto' 는 앱 테마가 아니라 RN useColorScheme 을 따라 시스템 테마가 남을 수 있다 */}
        <StatusBar style={isDark ? 'light' : 'dark'} animated />
        {/* iOS 는 react-native-screens 가 상단 바를 쥔다: 지정하지 않으면 'auto' 가 앱이 아닌 시스템 테마로 계산된다 */}
        <Stack screenOptions={{ headerShown: false, statusBarStyle: isDark ? 'light' : 'dark' }}>
          {/*
        가드에 막혔을 때 갈 곳을 명시한다. 생략하면 expo-router 가 첫 화면을 자동으로 고르는데,
        (tabs) 레이아웃이 _layout.ios.tsx 처럼 플랫폼 파일이면 '/(tabs)/_layout.ios' 로 이동해 404 가 된다.
      */}
          <Stack.Protected guard={isLoggedIn} redirectTo="/login">
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!isLoggedIn} redirectTo="/chats">
            <Stack.Screen name="login" />
            <Stack.Screen name="oauth/callback" />
          </Stack.Protected>
        </Stack>
      </View>
    </NavigationThemeProvider>
  );
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <I18nProvider>
          <RQProvider>
            <AuthProvider>
              <NotificationProvider>
                <AnimateAppLoader>
                  <RootStackLayout />
                </AnimateAppLoader>
              </NotificationProvider>
            </AuthProvider>
          </RQProvider>
        </I18nProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
