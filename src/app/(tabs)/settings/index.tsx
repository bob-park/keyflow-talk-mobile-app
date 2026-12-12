import { use } from 'react';

import { Text, TouchableOpacity, View } from 'react-native';

import { AuthContext } from '@/shared/providers/auth/AuthProvider';
import { ThemeContext, ThemePreference } from '@/shared/providers/theme/ThemeProvider';

import cx from 'classnames';

const THEME_OPTIONS: { key: string; label: string }[] = [
  {
    key: 'light',
    label: '밝은 모드',
  },
  {
    key: 'dark',
    label: '어두운 모드',
  },
  {
    key: 'system',
    label: '시스템 설정과 같이',
  },
];

export default function Info() {
  // context
  const { theme, onUpdateTheme } = use(ThemeContext);
  const { onLogout } = use(AuthContext);

  return (
    <View className="bg-body dark:bg-body-dark flex size-full items-center justify-center gap-10">
      <Text className="text-content dark:text-content-dark">My Info</Text>

      <View className="w-full flex-col">
        {THEME_OPTIONS.map((option, index) => (
          <View key={option.key}>
            <TouchableOpacity
              className={cx(`flex flex-row items-center gap-3 px-4 py-4`, {
                'bg-accent dark:bg-accent-dark': theme === option.key,
              })}
              onPress={() => onUpdateTheme(option.key as ThemePreference)}
            >
              {/* label */}
              <Text
                className={cx('flex-1 text-[15px] font-semibold', {
                  'text-on-accent dark:text-on-accent-dark': theme === option.key,
                  'text-content dark:text-content-dark': theme !== option.key,
                })}
              >
                {option.label}
              </Text>

              {/* checkmark */}
              {theme === option.key && (
                <Text
                  className={cx({
                    'text-on-accent dark:text-on-accent-dark': theme === option.key,
                  })}
                >
                  체크
                </Text>
              )}
            </TouchableOpacity>

            {index < THEME_OPTIONS.length - 1 && <View className="ml-[60px]" />}
          </View>
        ))}
      </View>

      <View className="w-full flex-col">
        <TouchableOpacity className="flex flex-row items-center gap-3 px-4 py-4" onPress={onLogout}>
          <Text className="text-content dark:text-content-dark">로그아웃</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
