import { Text, View } from 'react-native';

import type { ChatMember } from '@/domain/chat/apis/chat.dto';
import MessageBubble from '@/domain/chat/components/MessageBubble';
import type { MessageActions } from '@/domain/chat/components/MessageBubble';
import { useUserSummary } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';
import { messageKey } from '@/utils/groupMessages';
import type { MessageBlock } from '@/utils/groupMessages';
import { unreadCount } from '@/utils/members';
import type { TimeDict } from '@/utils/relativeTime';

import cx from 'classnames';

type Group = Extract<MessageBlock, { kind: 'group' }>;

interface MessageGroupProps extends MessageActions {
  group: Group;
  now: Date;
  time: TimeDict;
  /** 메시지마다 안 읽은 수를 셀 방 멤버; 불러오기 전엔 `undefined` */
  members: ChatMember[] | undefined;
}

function Bubbles({ group, members, ...props }: Readonly<MessageGroupProps>) {
  const last = group.messages.length - 1;

  return group.messages.map((m, i) => (
    <MessageBubble
      key={messageKey(m)}
      message={m}
      mine={group.mine}
      tail={group.mine ? i === last : i === 0}
      showTime={i === last}
      unread={unreadCount(m, members)}
      // 답장·복사·수정·삭제 모두 서버에 있고 지워지지 않은 메시지에만 된다
      hasActions={!m.deleted && !m.pending && !m.failed}
      {...props}
    />
  ));
}

function OthersGroup({ senderId, ...props }: Readonly<MessageGroupProps & { senderId: string }>) {
  // queries
  const { summary } = useUserSummary(senderId);

  const name = summary?.username ?? '';

  return (
    <View className="mt-1.5 flex-row items-start gap-2">
      <UserAvatar userUniqueId={senderId} name={name} size={28} />
      <View className="max-w-[76%] min-w-0 items-start gap-[3px]">
        <Text className="text-content dark:text-content-dark mb-px text-xs font-semibold" numberOfLines={1}>
          {name}
        </Text>
        <Bubbles {...props} />
      </View>
    </View>
  );
}

/** 한 사람의 연속 메시지: 상대는 아바타·이름을 한 번, 내 것은 오른쪽에 */
export default function MessageGroup(props: Readonly<MessageGroupProps>) {
  const { group } = props;

  if (group.senderId !== null && !group.mine) return <OthersGroup senderId={group.senderId} {...props} />;

  return (
    <View className={cx('mt-1.5 flex-row', group.mine ? 'justify-end' : 'justify-center')}>
      <View className={cx('max-w-[76%] min-w-0 gap-[3px]', group.mine ? 'items-end' : 'items-center')}>
        <Bubbles {...props} />
      </View>
    </View>
  );
}
