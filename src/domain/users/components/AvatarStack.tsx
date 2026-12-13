import { View } from 'react-native';

import { useUserSummary } from '@/domain/users/queries/userSummary';
import UserAvatar from '@/shared/components/avatar/UserAvatar';

interface StackedAvatarProps {
  userId: string;
  size: number;
}

function StackedAvatar({ userId, size }: Readonly<StackedAvatarProps>) {
  // queries
  const { summary } = useUserSummary(userId);

  return <UserAvatar userUniqueId={userId} name={summary?.username} size={size} />;
}

/** 방 아바타: 한 명이면 38pt 하나, 둘 이상이면 앞의 두 명을 28pt 로 같은 자리에 비스듬히 겹친다 */
export default function AvatarStack({ userIds }: Readonly<{ userIds: string[] }>) {
  const [first, second] = userIds;

  if (!first) {
    return null;
  }

  if (!second) {
    return <StackedAvatar userId={first} size={38} />;
  }

  return (
    <View className="size-[38px]" accessible={false} importantForAccessibility="no-hide-descendants">
      <View className="absolute top-0 left-0">
        <StackedAvatar userId={first} size={28} />
      </View>
      {/* 불투명한 받침과 줄 배경색 테두리: 첫 글자 배경은 반투명이라 첫 아바타가 비쳐 보인다 */}
      <View className="bg-body dark:bg-body-dark border-body dark:border-body-dark absolute -right-0.5 -bottom-0.5 rounded-full border-2">
        <StackedAvatar userId={second} size={28} />
      </View>
    </View>
  );
}
