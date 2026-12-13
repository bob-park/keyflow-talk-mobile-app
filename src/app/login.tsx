import { useContext, useEffect, useState } from 'react';

import { AccessibilityInfo, ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

import { exchangeCodeAsync, useAuthRequest } from 'expo-auth-session';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';

import { MaterialIcons } from '@expo/vector-icons';

import KeyflowLogo from '@/shared/components/logo/KeyflowLogo';
import { AuthContext, discovery, redirectUri } from '@/shared/providers/auth/AuthProvider';
import delay from '@/utils/delay';

import cx from 'classnames';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

WebBrowser.maybeCompleteAuthSession();

const { clientId, clientSecret } = Constants.expoConfig?.extra?.auth ?? {};

export default function LoginPage() {
  // context
  const { onLoggedIn } = useContext(AuthContext);

  // state
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [loginFailed, setLoginFailed] = useState<boolean>(false);

  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [request, response, promptAsync] = useAuthRequest(
    {
      clientId,
      clientSecret,
      scopes: ['openid', 'profile', 'users:read:summary'],
      redirectUri,
      responseType: 'code',
    },
    discovery,
  );

  // handle
  const showLoginFailed = () => {
    setLoginFailed(true);
    // iOS 는 accessibilityLiveRegion 을 읽지 않는다
    AccessibilityInfo.announceForAccessibility(t('login.failed'));
  };

  // useEffect
  useEffect(() => {
    // 인증 서버가 오류로 돌려보낸 경우; 취소·닫기(cancel/dismiss)는 사용자가 고른 것이라 알리지 않는다
    if (response?.type === 'error') showLoginFailed();
    if (response?.type === 'success') {
      setIsLoggingIn(true);

      const { code } = response.params;

      exchangeCodeAsync(
        {
          clientId,
          clientSecret,
          redirectUri,
          code,
          extraParams: { code_verifier: request?.codeVerifier || '', grant_type: 'authorization_code' },
        },
        discovery,
      )
        .then((data) => {
          onLoggedIn(data);
        })
        .then(async () => {
          await delay(1_000);
        })
        .catch((err) => {
          console.error(err);
          // 버튼을 다시 쓸 수 있게 한다: 그대로 두면 "로그인 중" 에 멈춰 앱을 껐다 켜야 했다
          setIsLoggingIn(false);
          showLoginFailed();
        });
    }
  }, [response]);

  return (
    <View className="bg-body dark:bg-body-dark flex size-full flex-col items-center justify-center gap-10 p-10">
      <View className="flex flex-col items-center justify-center gap-4">
        <KeyflowLogo size={96} />

        <View className="">
          <Text className="text-content dark:text-content-dark text-4xl font-semibold">{t('login.title')}</Text>
        </View>
      </View>
      <View className="w-[80%]">
        <TouchableOpacity
          className={cx('rounded-element flex flex-row items-center justify-center gap-2 p-4', {
            'bg-accent dark:bg-accent-dark': !isLoggingIn,
            'bg-accent-muted dark:bg-accent-muted-dark': isLoggingIn,
          })}
          disabled={isLoggingIn}
          onPress={() => {
            setLoginFailed(false);
            // 비공개(ephemeral) 세션: iOS 의 "로그인하려고 합니다" 확인 창이 뜨지 않고,
            // 브라우저에 로그인 쿠키를 남기지 않아 로그아웃 후에는 항상 다시 인증한다.
            promptAsync({ preferEphemeralSession: true });
          }}
        >
          {isLoggingIn ? (
            <ActivityIndicator size="small" color={isDark ? '#ffffff' : '#000000'} />
          ) : (
            <MaterialIcons name="login" size={24} color={isDark ? '#111111' : '#ffffff'} />
          )}
          <Text
            className={cx('text-xl font-semibold', {
              'text-on-accent dark:text-on-accent-dark': !isLoggingIn,
              'text-content dark:text-content-dark': isLoggingIn,
            })}
          >
            {isLoggingIn ? t('login.loggingIn') : t('login.submit')}
          </Text>
        </TouchableOpacity>
        {loginFailed && (
          <Text
            className="text-error-text dark:text-error-text-dark mt-3 text-center text-sm"
            accessibilityLiveRegion="polite"
          >
            {t('login.failed')}
          </Text>
        )}
      </View>
    </View>
  );
}
