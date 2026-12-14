import { use, useState } from 'react';

import { Alert, Pressable, Text, View } from 'react-native';

import { useRouter } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { useUserDetail } from '@/domain/users/queries/userDetail';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import BottomSheet from '@/shared/components/sheet/BottomSheet';
import useIconColors from '@/shared/hooks/useIconColors';
import { AuthContext } from '@/shared/providers/auth/AuthProvider';

import { useTranslation } from 'react-i18next';

/** 넓은 화면 사이드바 아래의 내 프로필 줄. 누르면 설정·로그아웃 메뉴가 올라온다 */
export default function ProfileMenu() {
  // state
  const [open, setOpen] = useState<boolean>(false);

  // context
  const { userinfo, onLogout } = use(AuthContext);

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();
  const router = useRouter();

  // queries
  const { user } = useUserDetail(userinfo?.sub);

  const name = user?.username ?? userinfo?.name;

  // handle
  const handleSettings = () => {
    setOpen(false);
    router.navigate('/settings');
  };

  const handleLogout = () => {
    const close = () => setOpen(false);
    // 시트를 먼저 닫으면 iOS 에서 시트와 함께 확인 창이 사라진다: 답한 뒤에 닫는다(MessageActionsSheet 와 같다)
    Alert.alert(
      t('settings.logoutConfirmTitle'),
      undefined,
      [
        { text: t('chat.cancel'), style: 'cancel', onPress: close },
        {
          text: t('settings.logout'),
          style: 'destructive',
          onPress: () => {
            close();
            onLogout().catch(console.error);
          },
        },
      ],
      { onDismiss: close },
    );
  };

  return (
    <>
      {/* 데스크탑 사이드바의 사용자 메뉴와 같은 모양: 테두리 친 칸으로 방 목록과 나눈다 */}
      <View className="px-2 pt-2">
        <Pressable
          className="border-content/10 dark:border-content-dark/10 rounded-element flex-row items-center gap-2 border p-2 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={name ? `${name}, ${t('settings.accountMenu')}` : t('settings.accountMenu')}
          onPress={() => setOpen(true)}
        >
          <UserAvatar userUniqueId={userinfo?.sub} name={name} size={32} />
          <View className="min-w-0 flex-1">
            <Text className="text-content dark:text-content-dark text-sm font-semibold" numberOfLines={1}>
              {name}
            </Text>
            {!!userinfo?.email && (
              <Text className="text-muted dark:text-muted-dark text-xs" numberOfLines={1}>
                {userinfo.email}
              </Text>
            )}
          </View>
          <Icon name="chevronUpDown" size={14} color={colors.muted} />
        </Pressable>
      </View>

      <BottomSheet visible={open} onClose={() => setOpen(false)} accessibilityLabel={t('settings.accountMenu')}>
        <Pressable
          className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
          accessibilityRole="menuitem"
          onPress={handleSettings}
        >
          <Ionicons name="settings-outline" size={20} color={colors.content} />
          <Text className="text-content dark:text-content-dark text-base">{t('tabs.settings')}</Text>
        </Pressable>
        <Pressable
          className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
          accessibilityRole="menuitem"
          onPress={handleLogout}
        >
          <Icon name="logout" size={20} color={colors.errorText} />
          <Text className="text-error-text dark:text-error-text-dark text-base">{t('settings.logout')}</Text>
        </Pressable>
      </BottomSheet>
    </>
  );
}
