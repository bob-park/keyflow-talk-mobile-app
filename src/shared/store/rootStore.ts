import AsyncStorage from '@react-native-async-storage/async-storage';

import { ChatState } from '@/domain/chat/store/chat.state';
import createChatSlice from '@/domain/chat/store/slice';
import { NotificationState } from '@/domain/notifications/store/notifications.state';
import createNotificationSlice from '@/domain/notifications/store/slice';
import createThemeSlice from '@/domain/theme/store/slice';
import { ThemeState } from '@/domain/theme/store/theme.state';
import createUserSlice from '@/domain/users/store/slice';
import { UserState } from '@/domain/users/store/users.state';
import { UserInfo } from '@/shared/providers/auth/AuthProvider';
import { ThemePreference } from '@/shared/providers/theme/ThemeProvider';
import { FontSize, toFontSize } from '@/utils/fontScale';

import { create } from 'zustand';
import { createJSONStorage, devtools, persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

export const useStore = create<BoundState>()(
  devtools(
    persist(
      immer((...a) => ({
        ...createUserSlice(...a),
        ...createThemeSlice(...a),
        ...createNotificationSlice(...a),
        ...createChatSlice(...a),
      })),
      {
        name: 'keyflow-talk',
        storage: createJSONStorage(() => AsyncStorage),
        partialize: (
          state,
        ): {
          userinfo?: UserInfo;
          themePreference?: ThemePreference;
          fontSize: FontSize;
          userProviderId?: string;
          pinnedRoomIds: string[];
        } => ({
          userinfo: state.userinfo,
          themePreference: state.themePreference,
          fontSize: state.fontSize,
          userProviderId: state.userProviderId,
          pinnedRoomIds: state.pinnedRoomIds,
        }),
        // 저장된 글자 크기가 모르는 값이면 기본으로 되돌린다
        merge: (persisted, current) => {
          const saved = persisted as Partial<BoundState> | undefined;
          return { ...current, ...saved, fontSize: toFontSize(saved?.fontSize) };
        },
      },
    ),
    { name: 'keyflow-talk', enabled: process.env.NODE_ENV !== 'production' },
  ),
);

export type BoundState = UserState & ThemeState & NotificationState & ChatState;
