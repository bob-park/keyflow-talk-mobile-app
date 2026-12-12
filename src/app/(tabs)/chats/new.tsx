import { useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRouter } from 'expo-router';

import UserPicker from '@/domain/chat/components/UserPicker';
import { useCreateRoom } from '@/domain/chat/queries/rooms';
import type { UserSummary } from '@/domain/users/apis/users.dto';
import Icon from '@/shared/components/icons/Icon';
import SectionHead from '@/shared/components/section/SectionHead';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';
import { addPick, removePick } from '@/utils/members';
import { ROOM_TITLE_MAX, newRoomTitle, roomTitleError } from '@/utils/rooms';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

/** 새 대화방: 초대할 사람을 고르고 이름을 정한다(1명이면 비워도 됨). 만든 뒤 초대하고 그 방으로 간다 */
export default function NewChat() {
  // state
  const [picks, setPicks] = useState<UserSummary[]>([]);
  // 입력한 것만: 사람을 골라도 바뀌지 않는다
  const [typedTitle, setTypedTitle] = useState<string>('');
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);

  // store
  const userinfo = useStore((s) => s.userinfo);

  // hooks
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useIconColors();

  // queries
  const { createRoom, isLoading } = useCreateRoom({
    onSuccess: ({ room, failed: notInvited }) => {
      if (notInvited.length > 0) Alert.alert(t('chat.inviteFailed', { names: notInvited.join(', ') }));
      // useCreateRoom 이 방 목록을 이미 다시 부르는 중이다: 대화방 화면이 목록에 아직 없는 새 방을 사라진 방으로 보지 않는다
      router.replace({ pathname: '/chats/[roomId]', params: { roomId: room.id } });
    },
    onError: () => setFailed(true),
  });

  // 1명이면 1:1 방: 비운 이름은 두 사람 이름이 되고, 각자에게 상대 이름으로 보인다
  const direct = picks.length === 1;
  const title = newRoomTitle(
    typedTitle,
    userinfo?.name ?? null,
    picks.map((p) => p.username),
  );
  const titleError = submitted ? roomTitleError(title) : null;
  const titleErrorText =
    titleError === 'tooLong'
      ? t('chat.titleTooLong')
      : picks.length > 1
        ? t('chat.nameRequired')
        : t('chat.titleRequired');

  // handle
  const handleBack = () => (router.canGoBack() ? router.back() : router.replace('/chats'));

  const handleSubmit = () => {
    setSubmitted(true);
    if (roomTitleError(title)) return;
    setFailed(false);
    createRoom({ title: title.trim(), description: null, invitees: picks });
  };

  return (
    <KeyboardAvoidingView
      className="bg-surface dark:bg-surface-dark flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        className="border-content/10 dark:border-content-dark/10 flex-row items-center gap-1 border-b pr-3 pb-1"
        style={{ paddingTop: insets.top }}
      >
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.back')}
          disabled={isLoading}
          onPress={handleBack}
        >
          <Icon name="chevronLeft" size={22} color={colors.content} />
        </Pressable>
        <Text
          className="text-content dark:text-content-dark min-w-0 flex-1 text-base font-semibold"
          accessibilityRole="header"
          numberOfLines={1}
        >
          {t('chat.newRoom')}
        </Text>
        <Pressable
          className="bg-accent dark:bg-accent-dark rounded-element min-h-9 flex-row items-center gap-1.5 px-3.5 active:opacity-70"
          accessibilityRole="button"
          accessibilityState={{ busy: isLoading, disabled: isLoading }}
          disabled={isLoading}
          hitSlop={4}
          onPress={handleSubmit}
        >
          {isLoading && <ActivityIndicator size="small" color={colors.onAccent} />}
          <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">
            {picks.length > 0 ? t('chat.startChat', { n: picks.length }) : t('chat.create')}
          </Text>
        </Pressable>
      </View>

      <View className="flex-1 px-4" style={{ paddingBottom: insets.bottom }}>
        <View className="flex-row items-center">
          <View className="flex-1">
            <SectionHead label={t('chat.roomName')} />
          </View>
          {(!direct || typedTitle.trim() === '') && (
            <Text
              className={cx(
                'rounded-element ml-2 px-1.5 py-px text-[10px] font-semibold',
                direct
                  ? 'bg-success-muted dark:bg-success-muted-dark text-success-text dark:text-success-text-dark'
                  : 'bg-error-muted dark:bg-error-muted-dark text-error-text dark:text-error-text-dark',
              )}
            >
              {direct ? t('chat.roomNameAuto') : t('chat.roomNameRequired')}
            </Text>
          )}
        </View>
        <TextInput
          className={cx(
            'bg-bubble-in dark:bg-bubble-in-dark rounded-element text-content dark:text-content-dark mt-1 min-h-11 px-3 text-sm',
            titleError && 'border-error dark:border-error-dark border',
          )}
          value={typedTitle}
          placeholder={direct ? t('chat.roomNameAutoHint') : t('chat.roomNamePlaceholder')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t('chat.roomName')}
          accessibilityHint={titleError ? titleErrorText : undefined}
          maxLength={ROOM_TITLE_MAX}
          editable={!isLoading}
          returnKeyType="done"
          onChangeText={setTypedTitle}
        />
        {titleError && (
          <Text className="text-error-text dark:text-error-text-dark mt-1 text-xs" accessibilityRole="alert">
            {titleErrorText}
          </Text>
        )}
        {failed && (
          <Text className="text-error-text dark:text-error-text-dark mt-1 text-xs" accessibilityRole="alert">
            {t('chat.createFailed')}
          </Text>
        )}

        <View className="mt-3">
          <SectionHead
            label={picks.length > 0 ? `${t('chat.newChatPeople')} · ${picks.length}` : t('chat.newChatPeople')}
          />
        </View>
        <View className="mt-1 flex-1">
          <UserPicker
            picks={picks}
            excludeId={userinfo?.sub}
            disabled={isLoading}
            onPick={(user) => setPicks((p) => addPick(p, user))}
            onRemove={(id) => setPicks((p) => removePick(p, id))}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
