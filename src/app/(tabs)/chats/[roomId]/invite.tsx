import { useState } from 'react';

import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLocalSearchParams, useRouter } from 'expo-router';

import { useQuery } from '@tanstack/react-query';

import UserPicker from '@/domain/chat/components/UserPicker';
import { membersQuery, useInviteMember } from '@/domain/chat/queries/members';
import type { UserSummary } from '@/domain/users/apis/users.dto';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { isAlreadyMember } from '@/utils/members';
import { isForbiddenOrGone } from '@/utils/messages';

import cx from 'classnames';
import { HTTPError } from 'ky';
import { useTranslation } from 'react-i18next';

/** 사람 초대: 누르면 바로 초대하고, 다음 사람을 고를 수 있게 화면은 남는다 */
export default function InviteMembers() {
  // state
  // 마지막으로 누른 사람의 결과
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  // hooks
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useIconColors();

  // queries
  const membersStatus = useQuery(membersQuery(roomId));
  const members = membersStatus.data;
  const { invite, isLoading } = useInviteMember(roomId);

  // handle
  const handleBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/chats/[roomId]/members', params: { roomId } });

  const handleInvite = (user: UserSummary) => {
    setNotice(null);
    invite(
      { userId: user.id, name: user.username },
      {
        onSuccess: () => setNotice({ text: t('chat.invited', { name: user.username }) }),
        onError: (err) =>
          setNotice({
            text: isForbiddenOrGone(err)
              ? t('chat.notAllowed')
              : err instanceof HTTPError
                ? t('chat.serverError')
                : t('chat.networkError'),
            error: true,
          }),
      },
    );
  };

  return (
    <View className="bg-surface dark:bg-surface-dark flex-1">
      <View
        className="border-content/10 dark:border-content-dark/10 flex-row items-center gap-1 border-b pr-3 pb-1"
        style={{ paddingTop: insets.top }}
      >
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.back')}
          onPress={handleBack}
        >
          <Icon name="chevronLeft" size={22} color={colors.content} />
        </Pressable>
        <Text
          className="text-content dark:text-content-dark min-w-0 flex-1 text-base font-semibold"
          accessibilityRole="header"
          numberOfLines={1}
        >
          {t('chat.inviteTitle')}
        </Text>
      </View>

      <View className="flex-1 px-4 pt-3" style={{ paddingBottom: insets.bottom }}>
        <Text
          className={cx(
            'min-h-5 pb-2 text-xs',
            notice?.error ? 'text-error-text dark:text-error-text-dark' : 'text-muted dark:text-muted-dark',
          )}
          accessibilityLiveRegion="polite"
          accessibilityRole={notice?.error ? 'alert' : 'text'}
        >
          {notice?.text ?? ''}
        </Text>
        {/* 멤버를 모르면 누가 이미 있는지 알 수 없다: 목록을 받은 뒤에만 고르게 한다 */}
        {members ? (
          <UserPicker
            isMember={(userId) => isAlreadyMember(members, userId)}
            disabled={isLoading}
            onPick={handleInvite}
          />
        ) : membersStatus.isError ? (
          <View className="items-center gap-3 p-6" accessibilityRole="alert">
            <Text className="text-error-text dark:text-error-text-dark text-center text-sm">
              {t('chat.membersFailed')}
            </Text>
            <Pressable
              className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
              accessibilityRole="button"
              onPress={() => membersStatus.refetch()}
            >
              <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">
                {t('chat.tryAgain')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <ActivityIndicator className="mt-6" />
        )}
      </View>
    </View>
  );
}
