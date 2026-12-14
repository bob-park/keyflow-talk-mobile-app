import { use } from 'react';

import { Alert, Pressable, Text, View } from 'react-native';

import { useUserDetail } from '@/domain/users/queries/userDetail';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import { AuthContext } from '@/shared/providers/auth/AuthProvider';

import cx from 'classnames';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

/** 설정의 프로필 카드(가로형): 이름·직급·아이디, 그룹 칩, 로그아웃 */
export default function ProfileCard() {
  // context
  const { userinfo, onLogout } = use(AuthContext);

  // hooks
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();

  // queries
  const { user, isLoading } = useUserDetail(userinfo?.sub);

  // Icon 은 색 값을 받는다: --color-muted / --color-error-text 와 같은 값
  const isDark = colorScheme === 'dark';
  const mutedColor = isDark ? '#a6a6a6' : '#656565';
  const errorColor = isDark ? '#ffaea7' : '#a81c23';
  // 불러오는 동안은 로그인 정보의 이름으로 먼저 보여 준다
  const name = user?.username ?? userinfo?.name;
  const groups = user?.groups ?? [];

  return (
    <View className="bg-surface dark:bg-surface-dark rounded-container gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <UserAvatar userUniqueId={userinfo?.sub} name={name} size={52} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-baseline gap-1.5">
            <Text className="text-content dark:text-content-dark shrink text-base font-semibold" numberOfLines={1}>
              {name}
            </Text>
            {!!user?.position?.name && (
              <Text className="text-content-secondary dark:text-content-secondary-dark text-sm" numberOfLines={1}>
                {user.position.name}
              </Text>
            )}
          </View>
          <Text className="text-muted dark:text-muted-dark text-sm" numberOfLines={1}>
            {user?.userId ?? userinfo?.userId}
          </Text>
        </View>
      </View>

      {/* 불러오는 동안 그룹 칩 자리를 잡아 둔다: 다 불러온 뒤 카드 높이가 바뀌지 않게 */}
      {isLoading && (
        <View
          className="flex-row items-center gap-1.5"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="users" size={16} color={mutedColor} />
          {/* 실제 칩과 같은 글자·여백으로 높이를 맞춘다: 글자 크기 설정이 바뀌어도 같다 */}
          {['w-20', 'w-14'].map((width) => (
            <View key={width} className={cx('rounded-inner bg-bubble-in dark:bg-bubble-in-dark px-2 py-1', width)}>
              <Text className="text-xs opacity-0"> </Text>
            </View>
          ))}
        </View>
      )}

      {groups.length > 0 && (
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Icon name="users" size={16} color={mutedColor} />
          {groups.map(({ id, isLeader, group }) => (
            <View
              key={id}
              className={cx(
                'rounded-inner px-2 py-1',
                isLeader ? 'bg-accent dark:bg-accent-dark' : 'bg-bubble-in dark:bg-bubble-in-dark',
              )}
            >
              <Text
                className={cx(
                  'text-xs',
                  isLeader
                    ? 'text-on-accent dark:text-on-accent-dark font-semibold'
                    : 'text-content dark:text-content-dark',
                )}
              >
                {isLeader ? `${group.name} · ${t('settings.leader')}` : group.name}
              </Text>
            </View>
          ))}
        </View>
      )}

      <Pressable
        className="border-error dark:border-error-dark rounded-element min-h-11 flex-row items-center justify-center gap-1.5 border px-4 active:opacity-70"
        accessibilityRole="button"
        onPress={() =>
          Alert.alert(t('settings.logoutConfirmTitle'), undefined, [
            { text: t('chat.cancel'), style: 'cancel' },
            { text: t('settings.logout'), style: 'destructive', onPress: () => onLogout().catch(console.error) },
          ])
        }
      >
        <Icon name="logout" size={16} color={errorColor} />
        <Text className="text-error-text dark:text-error-text-dark text-sm font-semibold">{t('settings.logout')}</Text>
      </Pressable>
    </View>
  );
}
