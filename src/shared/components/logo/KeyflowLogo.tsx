import { useEffect } from 'react';

import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useColorScheme } from 'nativewind';

// K 마크 기하는 데스크톱(DESK) src-tauri/icons/tray.svg 와 같다. 마크가 x 230~814 라 viewBox 를 10 옮겨 가운데 둔다.
const VIEW_BOX = '10 0 1024 1024';
const CHEVRON_UP = 'M420 512 L720 230 c36-32 94-7 94 41 c0 15-6 30-18 40 L580 512 Z';
const CHEVRON_DOWN = 'M420 512 L580 512 L796 713 c12 10 18 25 18 40 c0 48-58 73-94 41 Z';

const COLORS = {
  light: { bar: '#161616', up: '#6a6a6a', down: '#9e9e9e' },
  dark: { bar: '#ffffff', up: '#d4d4d4', down: '#9e9e9e' },
};

const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
const BAR_MS = 500;
const CHEVRON_DELAY_MS = 300;
const CHEVRON_MS = 900;

interface KeyflowLogoProps {
  size: number;
  animated?: boolean;
  onAnimationEnd?: () => void;
}

/**
 * KeyFlow K 로고. `animated` 면 막대가 위아래로 서고(scaleY) 꺾쇠가 왼쪽에서 미끄러져 들어온 뒤 `onAnimationEnd` 를 부른다.
 * 막대와 꺾쇠를 따로 움직이려고 같은 viewBox 의 Svg 두 장을 겹친다(막대 중심 y=512 가 뷰 중심이라 scaleY 가 제자리에서 선다).
 */
export default function KeyflowLogo({ size, animated = false, onAnimationEnd }: Readonly<KeyflowLogoProps>) {
  // hooks
  const { colorScheme } = useColorScheme();
  const colors = COLORS[colorScheme === 'dark' ? 'dark' : 'light'];

  const barScale = useSharedValue(animated ? 0 : 1);
  const chevronX = useSharedValue(animated ? -60 : 0);
  const chevronOpacity = useSharedValue(animated ? 0 : 1);

  // useEffect
  useEffect(() => {
    if (!animated) return;

    barScale.value = withTiming(1, { duration: BAR_MS, easing: EASE_OUT });
    chevronX.value = withDelay(CHEVRON_DELAY_MS, withTiming(0, { duration: CHEVRON_MS, easing: EASE_OUT }));
    chevronOpacity.value = withDelay(
      CHEVRON_DELAY_MS,
      withTiming(1, { duration: CHEVRON_MS, easing: EASE_OUT }, (finished) => {
        if (finished && onAnimationEnd) scheduleOnRN(onAnimationEnd);
      }),
    );
  }, []);

  // handle
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: barScale.value }] }));
  const chevronStyle = useAnimatedStyle(() => ({
    opacity: chevronOpacity.value,
    transform: [{ translateX: chevronX.value }],
  }));

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, barStyle]}>
        <Svg width={size} height={size} viewBox={VIEW_BOX}>
          <Rect x={230} y={200} width={150} height={624} rx={75} fill={colors.bar} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, chevronStyle]}>
        <Svg width={size} height={size} viewBox={VIEW_BOX}>
          <Path d={CHEVRON_UP} fill={colors.up} />
          <Path d={CHEVRON_DOWN} fill={colors.down} />
        </Svg>
      </Animated.View>
    </View>
  );
}
