import { useEffect, useState } from 'react';

import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import type { UserSummary } from '@/domain/users/apis/users.dto';
import { useUserSearch } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { uniqueUsers } from '@/utils/users';

import { FlashList } from '@shopify/flash-list';
import cx from 'classnames';
import { useTranslation } from 'react-i18next';

const SEARCH_DEBOUNCE_MS = 300;

interface UserPickerProps {
  /** 고른 사람: 검색창 위에 칩으로 보이고, 행에는 체크 표시. 없으면 고르는 즉시 `onPick` 만 부른다(초대) */
  picks?: UserSummary[];
  onPick: (user: UserSummary) => void;
  onRemove?: (id: string) => void;
  /** 이미 방에 있는 사람: 행이 비활성 */
  isMember?: (userId: string) => boolean;
  /** 목록에서 뺄 사람(나) */
  excludeId?: string;
  disabled?: boolean;
}

/** 사람 검색: 비워 두면 모두를, 입력하면 이름이 맞는 사람을 서버 페이지 단위로 보여 준다 */
export default function UserPicker({
  picks,
  onPick,
  onRemove,
  isMember,
  excludeId,
  disabled = false,
}: Readonly<UserPickerProps>) {
  // state
  const [query, setQuery] = useState<string>('');
  const [username, setUsername] = useState<string>('');

  // hooks
  const { t } = useTranslation();
  const colors = useIconColors();

  // queries
  const search = useUserSearch(username);

  const users = uniqueUsers(search.users, excludeId);
  const pickedIds = new Set(picks?.map((p) => p.id));

  // useEffect
  useEffect(() => {
    const id = setTimeout(() => setUsername(query.trim()), SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(id);
  }, [query]);

  // handle
  const handleEndReached = () => {
    if (search.hasMore && !search.isLoadingMore && !search.error) search.loadMore();
  };

  const renderEmpty = () => {
    if (search.isLoading) return <ActivityIndicator className="mt-6" />;
    if (search.error) {
      return (
        <View className="items-center gap-3 p-6" accessibilityRole="alert">
          <Text className="text-error-text dark:text-error-text-dark text-center text-sm">{t('chat.usersFailed')}</Text>
          <Pressable
            className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
            accessibilityRole="button"
            onPress={search.retry}
          >
            <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">{t('chat.tryAgain')}</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <Text className="text-muted dark:text-muted-dark p-6 text-center text-sm">
        {username ? t('chat.noUsers') : t('chat.noPeople')}
      </Text>
    );
  };

  const renderUser = (user: UserSummary) => {
    const member = isMember?.(user.id) ?? false;
    const picked = pickedIds.has(user.id);
    const position = user.position?.name;

    return (
      <Pressable
        className={cx('min-h-14 flex-row items-center gap-2.5 py-2 active:opacity-60', member && 'opacity-50')}
        accessibilityRole={picks ? 'checkbox' : 'button'}
        accessibilityLabel={[user.username, position, member && t('chat.alreadyMember')].filter(Boolean).join(', ')}
        accessibilityState={{ checked: picks ? picked : undefined, disabled: disabled || member }}
        disabled={disabled || member}
        onPress={() => (picked ? onRemove?.(user.id) : onPick(user))}
      >
        <UserAvatar userUniqueId={user.id} name={user.username} size={36} />
        <View className="min-w-0 flex-1">
          <Text className="text-content dark:text-content-dark text-sm font-semibold" numberOfLines={1}>
            {user.username}
          </Text>
          {position && (
            <Text className="text-muted dark:text-muted-dark text-xs" numberOfLines={1}>
              {position}
            </Text>
          )}
        </View>
        {member ? (
          <Text className="text-muted dark:text-muted-dark text-xs">{t('chat.alreadyMember')}</Text>
        ) : (
          picks && (
            <View
              className={cx(
                'size-5 items-center justify-center rounded-md border-[1.5px]',
                picked ? 'bg-accent dark:bg-accent-dark border-transparent' : 'border-divider dark:border-divider-dark',
              )}
            >
              {picked && <Icon name="check" size={13} color={colors.onAccent} />}
            </View>
          )
        )}
      </Pressable>
    );
  };

  return (
    <View className="flex-1">
      {picks && picks.length > 0 && (
        <ScrollView
          horizontal
          className="grow-0"
          contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {picks.map((user) => (
            <Pressable
              key={user.id}
              className="bg-accent-muted dark:bg-accent-muted-dark min-h-11 flex-row items-center gap-1.5 rounded-full py-1 pr-2 pl-1 active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel={t('chat.newChatRemove', { name: user.username })}
              disabled={disabled}
              onPress={() => onRemove?.(user.id)}
            >
              <UserAvatar userUniqueId={user.id} name={user.username} size={24} />
              <Text className="text-content dark:text-content-dark text-xs font-semibold">{user.username}</Text>
              <Icon name="close" size={12} color={colors.muted} />
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-element min-h-10 flex-row items-center gap-2 px-3">
        <Icon name="search" size={15} color={colors.muted} />
        <TextInput
          className="text-content dark:text-content-dark flex-1 text-sm"
          value={query}
          placeholder={t('chat.searchUsers')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={picks ? t('chat.newChatSearch') : t('chat.searchUsers')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          onChangeText={setQuery}
        />
      </View>

      <FlashList<UserSummary>
        data={users}
        keyExtractor={(user) => user.id}
        renderItem={({ item }) => renderUser(item)}
        extraData={{ picks, disabled }}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: 16 }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onEndReached={handleEndReached}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={search.isLoadingMore ? <ActivityIndicator className="my-3" /> : null}
      />
    </View>
  );
}
