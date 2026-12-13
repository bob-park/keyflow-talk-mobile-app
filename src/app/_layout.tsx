import { useContext } from 'react';

import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/app/global.css';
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

  const isDark = colorScheme === 'dark';
  // 모든 (중첩) 스택의 화면 배경이 이 테마를 칠한다. 없으면 react-navigation 기본(밝은) 테마가 깔린다
  const navigationTheme = isDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: '#1b1b1b' } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: '#f1f1f1' } };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <Stack screenOptions={{ headerShown: false }}>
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
                  <StatusBar style="auto" animated />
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
