import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRouter } from 'expo-router';

import { useQuery } from '@tanstack/react-query';

import type { ChatMember } from '@/domain/chat/apis/chat.dto';
import { membersQuery, useKickMember } from '@/domain/chat/queries/members';
import { useUserSummary } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import Icon from '@/shared/components/icons/Icon';
import SectionHead from '@/shared/components/section/SectionHead';
import useIconColors from '@/shared/hooks/useIconColors';
import { useStore } from '@/shared/store/rootStore';
import { activeMembers, canKick } from '@/utils/members';

import { FlashList } from '@shopify/flash-list';
import cx from 'classnames';
import { useTranslation } from 'react-i18next';

interface MemberRowProps {
  member: ChatMember;
  kickable: boolean;
  onKick: (member: ChatMember, name: string) => void;
}

function MemberRow({ member, kickable, onKick }: Readonly<MemberRowProps>) {
  // hooks
  const { t } = useTranslation();

  const colors = useIconColors();

  // queries
  const { summary } = useUserSummary(member.userId);

  const name = summary?.username ?? '';
  const position = summary?.position?.name;
  // 이름을 받은 뒤에만: 확인 창이 "님을 내보낼까요?" 로 뜨지 않게
  const canKickNow = kickable && !!summary;

  return (
    <View className="flex-row items-center">
      <Pressable
        className="min-h-14 min-w-0 flex-1 flex-row items-center gap-2.5 py-2 active:opacity-60"
        accessibilityLabel={[name || t('chat.unknownUser'), member.owner && t('chat.owner'), position]
          .filter(Boolean)
          .join(', ')}
        accessibilityActions={canKickNow ? [{ name: 'longpress', label: t('chat.kick', { name }) }] : undefined}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onKick(member, name)}
        disabled={!canKickNow}
        onLongPress={() => onKick(member, name)}
      >
        <UserAvatar userUniqueId={member.userId} name={name} size={36} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1.5">
            {summary ? (
              <Text className="text-content dark:text-content-dark shrink text-sm font-semibold" numberOfLines={1}>
                {name}
              </Text>
            ) : (
              <View className="bg-bubble-in dark:bg-bubble-in-dark h-3 w-20 rounded" />
            )}
            {member.owner && (
              <Text className="bg-accent-muted dark:bg-accent-muted-dark text-content dark:text-content-dark rounded-element px-1.5 py-px text-xs font-medium">
                {t('chat.owner')}
              </Text>
            )}
          </View>
          {position && (
            <Text className="text-muted dark:text-muted-dark text-xs" numberOfLines={1}>
              {position}
            </Text>
          )}
        </View>
      </Pressable>
      {/* 길게 누르기만으로는 내보내기를 찾을 수 없다: 보이는 버튼을 둔다 */}
      {canKickNow && (
        <Pressable
          className="size-11 items-center justify-center active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={t('chat.kickMenu', { name })}
          onPress={() => onKick(member, name)}
        >
          <Icon name="more" size={20} color={colors.content} />
        </Pressable>
      )}
    </View>
  );
}

/** 방에 있는 사람들, 초대 버튼, (방장이면) 길게 눌러 내보내기 */
interface MembersPanelProps {
  roomId: string;
  /** 좁은 화면(멤버 화면)의 뒤로 가기. 넓은 화면의 옆 패널은 방 헤더의 멤버 버튼으로 닫으니 없다 */
  onBack?: () => void;
  /** 모달로 떴을 때: 뒤로(‹) 대신 닫기(✕) 모양 */
  closeIcon?: boolean;
}

/** 방 멤버 목록: 머리줄(뒤로·제목·초대), 내보내기, 오류 시 다시 시도. 좁은 화면은 멤버 화면, 넓은 화면은 대화 옆 패널 */
export default function MembersPanel({ roomId, onBack, closeIcon = false }: Readonly<MembersPanelProps>) {
  // store
  const myId = useStore((s) => s.userinfo)?.sub;

  // hooks
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useIconColors();

  // queries
  const membersStatus = useQuery({ ...membersQuery(roomId), refetchOnWindowFocus: true });
  const { kick } = useKickMember(roomId);

  const members = activeMembers(membersStatus.data ?? []);
  const me = members.find((m) => m.userId === myId) ?? null;
  // 다시 부르기에 실패해도 마지막 목록은 남는다: 한 번도 못 받은 목록만 오류다
  const loaded = membersStatus.data !== undefined;

  // handle
  const handleKick = (member: ChatMember, name: string) =>
    Alert.alert(t('chat.kickConfirmTitle', { name }), t('chat.kickConfirmBody'), [
      { text: t('chat.cancel'), style: 'cancel' },
      { text: t('chat.kickConfirm'), style: 'destructive', onPress: () => kick(member) },
    ]);

  const renderEmpty = () => {
    if (!membersStatus.isError) return <ActivityIndicator className="mt-10" />;
    return (
      <View className="items-center gap-3 p-6" accessibilityRole="alert">
        <Text className="text-error-text dark:text-error-text-dark text-center text-sm">{t('chat.membersFailed')}</Text>
        <Pressable
          className="bg-accent dark:bg-accent-dark rounded-element min-h-11 justify-center px-5 active:opacity-70"
          accessibilityRole="button"
          onPress={() => membersStatus.refetch()}
        >
          <Text className="text-on-accent dark:text-on-accent-dark text-sm font-semibold">{t('chat.tryAgain')}</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View className="bg-surface dark:bg-surface-dark flex-1">
      <View
        className={cx(
          'border-content/10 dark:border-content-dark/10 flex-row items-center gap-1 border-b pr-3 pb-1',
          !onBack && 'min-h-11 pl-4',
        )}
        style={{ paddingTop: insets.top }}
      >
        {onBack && (
          <Pressable
            className="size-11 items-center justify-center active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel={closeIcon ? t('chat.closeViewer') : t('chat.back')}
            onPress={onBack}
          >
            <Icon name={closeIcon ? 'close' : 'chevronLeft'} size={22} color={colors.content} />
          </Pressable>
        )}
        <Text
          className="text-content dark:text-content-dark min-w-0 flex-1 text-base font-semibold"
          accessibilityRole="header"
          numberOfLines={1}
        >
          {t('chat.members')}
        </Text>
        <Pressable
          className="bg-bubble-in dark:bg-bubble-in-dark rounded-element min-h-9 flex-row items-center gap-1 px-3 active:opacity-70"
          accessibilityRole="button"
          accessibilityState={{ disabled: !loaded }}
          disabled={!loaded}
          hitSlop={4}
          onPress={() => router.push({ pathname: '/chats/[roomId]/invite', params: { roomId } })}
        >
          <Icon name="plus" size={15} color={colors.content} />
          <Text className="text-content dark:text-content-dark text-sm font-semibold">{t('chat.invite')}</Text>
        </Pressable>
      </View>

      <FlashList<ChatMember>
        data={members}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => <MemberRow member={item} kickable={canKick(me, item)} onKick={handleKick} />}
        extraData={me}
        ListHeaderComponent={
          loaded ? (
            <SectionHead label={`${t('chat.members')} · ${t('chat.memberCount', { count: members.length })}`} />
          ) : null
        }
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) }}
        ListEmptyComponent={loaded ? null : renderEmpty()}
      />
    </View>
  );
}
