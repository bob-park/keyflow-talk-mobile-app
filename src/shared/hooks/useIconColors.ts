import { useColorScheme } from 'nativewind';

/** Icon 은 색 값을 받는다: global.css 의 --color-content / muted / on-accent / error 와 같은 값 */
export default function useIconColors() {
  // hooks
  const { colorScheme } = useColorScheme();

  const isDark = colorScheme === 'dark';

  return {
    content: isDark ? '#ffffff' : '#000000',
    muted: isDark ? '#a6a6a6' : '#656565',
    onAccent: isDark ? '#111111' : '#ffffff',
    error: isDark ? '#ff705d' : '#c9303a',
  };
}
