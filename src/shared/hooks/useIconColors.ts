import { useColorScheme } from 'nativewind';

/** Icon 은 색 값을 받는다: global.css 의 --color-content / muted / on-accent / error / error-text / accent 와 같은 값 */
export default function useIconColors() {
  // hooks
  const { colorScheme } = useColorScheme();

  const isDark = colorScheme === 'dark';

  return {
    content: isDark ? '#ffffff' : '#000000',
    muted: isDark ? '#a6a6a6' : '#656565',
    onAccent: isDark ? '#111111' : '#ffffff',
    error: isDark ? '#ff705d' : '#c9303a',
    errorText: isDark ? '#ffaea7' : '#a81c23',
    accent: isDark ? '#f1f1f1' : '#1b1b1b',
    // global.css 의 --color-bubble-in (#0000000f / #ffffff1a) 을 surface (#ffffff / #262626) 위에 얹은 불투명 값:
    // 접힌 글을 흐리는 그라데이션용. 두 토큰 중 하나가 바뀌면 다시 계산한다
    bubbleIn: isDark ? '#3c3c3c' : '#f0f0f0',
  };
}
