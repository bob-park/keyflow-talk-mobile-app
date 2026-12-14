import { createContext, useContext, useEffect, useMemo } from 'react';

import { AccessibilityInfo, Linking, Pressable, Text, View } from 'react-native';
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

// custom toast
const toastConfig: ToastConfig = {
  selectedToast: ({ text1, text2, onPress }) => (
    <Pressable className="mt-4 w-full px-5 active:opacity-70" accessibilityRole="button" onPress={onPress}>
      <View
        className="rounded-container border-divider bg-surface dark:border-divider-dark dark:bg-surface-dark flex w-full flex-col items-center gap-1 border-[1px] px-8 py-4"
        style={{ shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 2, height: 4 } }}
      >
        <View className="w-full">
          <Text className="text-content dark:text-content-dark text-base font-semibold" numberOfLines={1}>
            {text1}
          </Text>
        </View>
        <View className="w-full">
          <Text className="text-content-secondary dark:text-content-secondary-dark text-sm" numberOfLines={2}>
            {text2}
          </Text>
        </View>
      </View>
    </Pressable>
  ),
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
  handleSuccess: (notificationId) => {},
  handleError: (notificationId, error) => {},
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

  // hooks
  const router = useRouter();
  const pathname = usePathname();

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

    const receivedListener = Notifications.addNotificationReceivedListener((notification) => {
      showToast({
        id: notification.request.identifier,
        title: notification.request.content.title || 'On Time 알리미',
        description: notification.request.content.body || '',
        read: false,
      });
    });

    const responseReceivedListener = Notifications.addNotificationResponseReceivedListener((response) => {});

    return () => {
      responseReceivedListener.remove();
      receivedListener.remove();
    };
  }, [userinfo]);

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

    if (!Device.isDevice) {
      console.warn('no device');
      return;
    }

    const projectId = Constants.expoConfig?.extra?.esp?.projectId ?? Constants.easConfig?.projectId;

    const token = await Notifications.getExpoPushTokenAsync({
      projectId,
    })
      .then((data) => data.data)
      .catch((err) => console.error(err));

    isLoggedIn &&
      createUserNotification({ type: Device.osName === 'iOS' ? 'IOS' : 'ANDROID', notificationToken: token || '' });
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
    Toast.show({
      type: 'selectedToast',
      text1: title,
      text2: description,
      onPress: () => {
        Toast.hide();
        onPress?.();
      },
    });
  };

  // memorize
  const memorizedContextValue = useMemo<NotificationContextType>(
    () => ({ userProviderId, showToast }),
    [userProviderId],
  );

  return (
    <NotificationContext value={memorizedContextValue}>
      {children}
      <Toast config={toastConfig} />
    </NotificationContext>
  );
}
