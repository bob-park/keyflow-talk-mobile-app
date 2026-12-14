import { use, useState } from 'react';

import { Alert, Pressable, Text, View } from 'react-native';

import { useRouter } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { useUserDetail } from '@/domain/users/queries/userDetail';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import BottomSheet from '@/shared/components/sheet/BottomSheet';
import { AuthContext } from '@/shared/providers/auth/AuthProvider';

import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

/** 넓은 화면 사이드바 아래의 내 프로필 줄. 누르면 설정·로그아웃 메뉴가 올라온다 */
export default function ProfileMenu() {
  // state
  const [open, setOpen] = useState<boolean>(false);

  // context
  const { userinfo, onLogout } = use(AuthContext);

  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const router = useRouter();

  // queries
  const { user } = useUserDetail(userinfo?.sub);

  // Icon 은 색 값을 받는다: --color-content / --color-muted / --color-error 와 같은 값
  const isDark = colorScheme === 'dark';
  const contentColor = isDark ? '#ffffff' : '#000000';
  const mutedColor = isDark ? '#a6a6a6' : '#656565';
  const errorColor = isDark ? '#ff705d' : '#c9303a';
  const name = user?.username ?? userinfo?.name;

  // handle
  const handleSettings = () => {
    setOpen(false);
    router.navigate('/settings');
  };

  const handleLogout = () => {
    setOpen(false);
    Alert.alert(t('settings.logoutConfirmTitle'), undefined, [
      { text: t('chat.cancel'), style: 'cancel' },
      { text: t('settings.logout'), style: 'destructive', onPress: () => onLogout().catch(console.error) },
    ]);
  };

  return (
    <>
      <Pressable
        className="rounded-element mx-2 flex-row items-center gap-2.5 px-2 py-2 active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={t('settings.accountMenu')}
        onPress={() => setOpen(true)}
      >
        <UserAvatar userUniqueId={userinfo?.sub} name={name} size={36} />
        <View className="min-w-0 flex-1">
          <Text className="text-content dark:text-content-dark text-sm font-semibold" numberOfLines={1}>
            {name}
          </Text>
          <Text className="text-muted dark:text-muted-dark text-xs" numberOfLines={1}>
            {user?.userId ?? userinfo?.userId}
          </Text>
        </View>
        <Icon name="more" size={18} color={mutedColor} />
      </Pressable>

      <BottomSheet visible={open} onClose={() => setOpen(false)} accessibilityLabel={t('settings.accountMenu')}>
        <Pressable
          className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
          accessibilityRole="menuitem"
          onPress={handleSettings}
        >
          <Ionicons name="settings-outline" size={20} color={contentColor} />
          <Text className="text-content dark:text-content-dark text-base">{t('tabs.settings')}</Text>
        </Pressable>
        <Pressable
          className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
          accessibilityRole="menuitem"
          onPress={handleLogout}
        >
          <Icon name="logout" size={20} color={errorColor} />
          <Text className="text-error dark:text-error-dark text-base">{t('settings.logout')}</Text>
        </Pressable>
      </BottomSheet>
    </>
  );
}
