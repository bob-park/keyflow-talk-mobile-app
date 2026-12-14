import type { ReactNode } from 'react';

import { View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import RoomListPane from '@/domain/chat/components/RoomListPane';
import ProfileMenu from '@/domain/settings/components/ProfileMenu';
import { WindowInsetsContext } from '@/shared/hooks/useWindowInsets';

import cx from 'classnames';

const SIDEBAR_WIDTH = 320;
export const CARD_MARGIN = 8;
// 카드 안 화면은 안전 영역을 이미 피한 자리에 놓인다: 위·아래를 또 띄우지 않게 0 을 준다
const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

/**
 * 넓은 화면(태블릿 가로 등)의 데스크탑 같은 틀: 왼쪽 사이드바(방 목록 + 내 프로필), 오른쪽 둥근 카드에 지금 화면(`children`).
 * 좁을 때는 틀 없이 `children` 만 꽉 채운다. 회전해도 `children` 이 다시 만들어지지 않게(열린 방·스택 유지) 넓든 좁든 같은
 * 자리에 둔다. 좌우 안전 영역은 루트 레이아웃이 이미 띄운다
 */
export default function WideShell({ wide, children }: Readonly<{ wide: boolean; children: ReactNode }>) {
  // hooks
  const insets = useSafeAreaInsets();

  return (
    <View className={cx('flex-1 flex-row', wide && 'bg-body dark:bg-body-dark')}>
      {wide && (
        <View style={{ width: SIDEBAR_WIDTH, paddingBottom: Math.max(insets.bottom, CARD_MARGIN) }}>
          <RoomListPane />
          <ProfileMenu />
        </View>
      )}
      <View
        className={cx('flex-1', wide && 'bg-surface dark:bg-surface-dark rounded-container overflow-hidden')}
        style={
          wide
            ? {
                marginTop: insets.top + CARD_MARGIN,
                marginBottom: Math.max(insets.bottom, CARD_MARGIN),
                marginRight: CARD_MARGIN,
              }
            : undefined
        }
      >
        <WindowInsetsContext.Provider value={wide ? insets : null}>
          <SafeAreaInsetsContext.Provider value={wide ? NO_INSETS : insets}>{children}</SafeAreaInsetsContext.Provider>
        </WindowInsetsContext.Provider>
      </View>
    </View>
  );
}
