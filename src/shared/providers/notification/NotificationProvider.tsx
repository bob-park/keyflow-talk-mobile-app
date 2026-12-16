import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { AccessibilityInfo, Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import Toast, { ToastConfig } from 'react-native-toast-message';

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';

import { useUserNotification } from '@/domain/notifications/queries/userNotification';
import { AuthContext } from '@/shared/providers/auth/AuthProvider';
import { useStore } from '@/shared/store/rootStore';

export interface NotificationMessage {
  id: string;
  title: string;
  message?: string;
  read: boolean;
  createdDate: Date;
}

// 화면 낭독기로 읽고 누를 시간이 되도록 기본값(4초)보다 길게 둔다
const TOAST_VISIBLE_MS = 5000;
// react-native-toast-message 의 기본 topOffset: 모션 줄이기용 토스트도 같은 자리에 뜬다
const TOAST_TOP = 40;
const FADE_MS = 175;

interface ToastContent {
  title: string;
  description?: string;
  onPress?: () => void;
}

function ToastCard({ title, description, onPress }: Readonly<ToastContent>) {
  return (
    <Pressable className="mt-4 w-full px-5 active:opacity-70" accessibilityRole="button" onPress={onPress}>
      <View
        className="rounded-container border-divider bg-surface dark:border-divider-dark dark:bg-surface-dark flex w-full flex-col items-center gap-1 border-[1px] px-8 py-4"
        style={{ boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(16, 24, 40, 0.04)' }}
      >
        <View className="w-full">
          <Text className="text-content dark:text-content-dark text-base font-semibold" numberOfLines={1}>
            {title}
          </Text>
        </View>
        <View className="w-full">
          <Text className="text-content-secondary dark:text-content-secondary-dark text-sm" numberOfLines={2}>
            {description}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

// custom toast
const toastConfig: ToastConfig = {
  selectedToast: ({ text1, text2, onPress }) => <ToastCard title={text1 ?? ''} description={text2} onPress={onPress} />,
};

// Only asked while the app is in the foreground, where the websocket toast already announces new messages.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: false,
  }),
});

interface NotificationContextType {
  userProviderId?: string;
  showToast: (message: { title: string; description?: string; onPress?: () => void }) => void;
}

export const NotificationContext = createContext<NotificationContextType>({
  showToast: () => {},
});

export default function NotificationProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  // context
  const { userinfo, isLoggedIn } = useContext(AuthContext);

  // store
  const userProviderId = useStore((s) => s.userProviderId);
  const setUserProviderId = useStore((s) => s.setUserProviderId);

  // state
  // 모션 줄이기에서 뜨는 토스트: 라이브러리의 미끄러짐 대신 제자리에서 흐려지며 나타난다
  const [stillToast, setStillToast] = useState<ToastContent | null>(null);

  // hooks
  const router = useRouter();
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();

  // queries
  const { createUserNotification } = useUserNotification(
    { userUniqueId: userinfo?.sub || '' },
    {
      onSuccess: (data) => {
        handleUpdateUserProviderId(data.id);
      },
    },
  );

  // useEffect
  useEffect(() => {
    if (!useStore.getState().userProviderId) {
      // init
      handleInit();
    }
  }, [userinfo]);

  useEffect(() => {
    if (!stillToast) return;
    const timer = setTimeout(() => setStillToast(null), TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [stillToast]);

  // handle
  const handleInit = async () => {
    if (Device.osName === 'Android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    const { status } = await Notifications.requestPermissionsAsync({
      ios: {
        allowBadge: true,
        allowAlert: true,
        allowSound: true,
      },
    });

    if (status !== 'granted') {
      return Linking.openSettings();
    }

    // An Android emulator with Google Play gets an FCM token; the iOS simulator is tested with `xcrun simctl push`.
    if (!Device.isDevice && Device.osName !== 'Android') {
      console.warn('no device');
      return;
    }

    const projectId = Constants.expoConfig?.extra?.esp?.projectId ?? Constants.easConfig?.projectId;

    const token = await Notifications.getExpoPushTokenAsync({
      projectId,
    })
      .then((data) => data.data)
      .catch((err) => console.error(err));

    // No token (an emulator without Google Play, no network): nothing to register.
    if (!token) return;

    isLoggedIn &&
      createUserNotification({
        type: ['iOS', 'iPadOS'].includes(Device.osName ?? '') ? 'IOS' : 'ANDROID',
        notificationToken: token,
      });
  };

  const handleUpdateUserProviderId = (id: string) => {
    setUserProviderId(id);
  };

  const showToast = ({
    id,
    title,
    description,
    read = true,
    onPress,
  }: {
    id?: string;
    title: string;
    description?: string;
    read?: boolean;
    /** 토스트를 눌렀을 때; 토스트는 먼저 닫힌다 */
    onPress?: () => void;
  }) => {
    Toast.hide();
    // 몇 초 뒤 사라지는 알림이라 화면 낭독기로도 읽어 준다
    AccessibilityInfo.announceForAccessibility(description ? `${title}, ${description}` : title);
    // shortcut: 모션 줄이기의 토스트는 쓸어서 닫을 수 없다(누르거나 기다린다)
    if (reduceMotion) {
      setStillToast({
        title,
        description,
        onPress: () => {
          setStillToast(null);
          onPress?.();
        },
      });
      return;
    }
    Toast.show({
      type: 'selectedToast',
      text1: title,
      text2: description,
      visibilityTime: TOAST_VISIBLE_MS,
      onPress: () => {
        Toast.hide();
        onPress?.();
      },
    });
  };

  // memorize
  const memorizedContextValue = useMemo<NotificationContextType>(
    () => ({ userProviderId, showToast }),
    [userProviderId, reduceMotion],
  );

  return (
    <NotificationContext value={memorizedContextValue}>
      {children}
      <Toast config={toastConfig} />
      {stillToast && (
        <Animated.View
          className="absolute inset-x-0"
          style={{ top: TOAST_TOP }}
          // 흐려지기는 모션 줄이기에서도 돈다: 기본값(System)이면 바로 끝나 버린다
          entering={FadeIn.duration(FADE_MS).reduceMotion(ReduceMotion.Never)}
          exiting={FadeOut.duration(FADE_MS).reduceMotion(ReduceMotion.Never)}
          pointerEvents="box-none"
        >
          <ToastCard {...stillToast} />
        </Animated.View>
      )}
    </NotificationContext>
  );
}
