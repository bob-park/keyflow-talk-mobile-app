import { useState } from 'react';

import { Text, View } from 'react-native';

import { Image } from 'expo-image';

import { avatarUrl } from '@/domain/users/apis/userSummary';
import { getAuthHandlers } from '@/shared/api/authHooks';

interface UserAvatarProps {
  userUniqueId?: string;
  /** 아바타 사진이 없을 때 첫 글자를 보여 줄 이름 */
  name?: string;
  size?: number;
}

export default function UserAvatar({ userUniqueId, name, size = 40 }: Readonly<UserAvatarProps>) {
  // state
  const [loadedId, setLoadedId] = useState<string>();

  const initial = [...(name?.trim() ?? '')][0]?.toUpperCase();
  const token = getAuthHandlers()?.getAccessToken();

  return (
    <View
      className="bg-accent-muted dark:bg-accent-muted-dark items-center justify-center overflow-hidden rounded-full"
      style={{ width: size, height: size }}
    >
      {/* 사진이 없거나 불러오지 못하면 이름 첫 글자가 기본 아바타가 된다 */}
      {initial && !(userUniqueId && loadedId === userUniqueId) && (
        <Text
          className="text-content dark:text-content-dark font-semibold"
          style={{ fontSize: size * 0.42 }}
          // 원 안에 맞춘 크기라 앱·OS 글자 크기 설정을 따르지 않는다
          allowFontScaling={false}
          accessible={false}
        >
          {initial}
        </Text>
      )}
      {userUniqueId && (
        <Image
          style={{ position: 'absolute', width: size, height: size }}
          source={{
            uri: avatarUrl(userUniqueId),
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }}
          // FlashList 가 행을 재사용할 때 이전 사람의 사진이 남지 않게 한다(사진이 없는 사람은 404 라 덮어쓰지 못한다)
          recyclingKey={userUniqueId}
          contentFit="cover"
          accessible={false}
          onLoad={() => setLoadedId(userUniqueId)}
        />
      )}
    </View>
  );
}
