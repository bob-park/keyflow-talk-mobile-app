import { createContext, useEffect, useMemo } from 'react';

import { Appearance, useColorScheme } from 'react-native';

import { useStore } from '@/shared/store/rootStore';
import { FONT_SCALE, textVars } from '@/utils/fontScale';

import { VariableContextProvider } from 'nativewind';

export type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: ThemePreference;
  onUpdateTheme: (theme: ThemePreference) => void;
}

export const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  onUpdateTheme: (preference: ThemePreference) => {},
});

// 숫자로 글자 크기를 직접 정하는 곳(style 의 fontSize 등)이 배율을 곱할 때 쓴다
export const useFontScale = () => useStore((state) => FONT_SCALE[state.fontSize]);

export default function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  // store
  const themePreference = useStore((state) => state.themePreference);
  const setThemePreference = useStore((state) => state.setThemePreference);

  // hooks
  const colorScheme = useColorScheme();
  const fontScale = useFontScale();

  // useEffect
  useEffect(() => {
    // NW5의 setColorScheme 은 Appearance.setColorScheme 에 위임된다.
    // 'system' 은 OS 를 따라가는 'unspecified' 로 매핑한다(구체 값을 강제하면 시스템 추종이 깨진다).
    Appearance.setColorScheme(themePreference === 'system' ? 'unspecified' : themePreference);
  }, [themePreference]);

  // memorize
  const contextValue = useMemo<ThemeContextType>(
    () => ({
      theme: themePreference,
      onUpdateTheme: setThemePreference,
    }),
    [themePreference, setThemePreference],
  );

  // Tailwind `text-*` 가 읽는 --text-* 를 배율대로 덮어쓴다. line-height 는 글자 크기의 비율이라 따라 커진다
  const textVariables = useMemo(() => textVars(fontScale), [fontScale]);

  return (
    <ThemeContext value={contextValue}>
      <VariableContextProvider value={textVariables}>{children}</VariableContextProvider>
    </ThemeContext>
  );
}
