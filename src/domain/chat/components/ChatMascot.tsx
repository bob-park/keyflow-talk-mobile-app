import { useEffect, useState } from 'react';

import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { useIsFocused } from 'expo-router';

import { useColorScheme } from 'nativewind';

// 데스크탑(keyflow-talk-app globals.css 의 mascot-*)과 같은 움직임
const FLOAT_MS = 1600;
const FLOAT_PX = 7;
const BLINK_EVERY_MS = 4600;
const BLINK_MS = 140;
// 끝없이 움직이지 않는다(WCAG 2.2.2): 약 6초 떠 있고 한 번 깜빡인 뒤 쉬고, 누르면 다시 움직인다
const IDLE_FLOATS = 2;
const IDLE_BLINKS = 1;
const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
const EASE_SPRING = Easing.bezier(0.2, 0.9, 0.3, 1.2);
const TRICKS = ['jump', 'spin', 'jelly', 'giggle', 'wow'] as const;
type Trick = (typeof TRICKS)[number];

/**
 * 방을 고르지 않았을 때 보이는 말풍선 캐릭터(데스크탑과 같은 모양). 잠깐 둥실 떠 있고 눈을 깜빡이며, 누르면 다섯 가지 재주 중
 * 하나를 부린다. 장식이라 화면 낭독기에는 숨긴다. 동작 줄이기 설정이면 움직이지 않는다.
 * 데스크탑의 "눈이 포인터를 따라감"은 터치 화면에 포인터가 없어 뺐다
 */
export default function ChatMascot() {
  // state
  const [busy, setBusy] = useState<boolean>(false);
  // 누를 때마다 올려 떠 있기·깜빡임을 다시 시작한다
  const [idleRun, setIdleRun] = useState<number>(0);

  // hooks
  const { colorScheme } = useColorScheme();
  const reduceMotion = useReducedMotion();
  // 방이 위에 열려 가려진 동안에는 쉰다
  const focused = useIsFocused();

  // 몸 전체(떠 있기)와 재주, 눈, 입을 따로 움직인다: 재주가 떠 있는 높이에서 시작하도록
  const float = useSharedValue(0);
  const blink = useSharedValue(1);
  const y = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const eye = useSharedValue(1);
  const mouthX = useSharedValue(1);
  const mouthY = useSharedValue(1);

  const isDark = colorScheme === 'dark';
  const bodyColor = isDark ? '#474747' : '#e2e2e2';

  // useEffect
  useEffect(() => {
    if (reduceMotion || !focused) return;
    float.value = withRepeat(
      withSequence(
        withTiming(-FLOAT_PX, { duration: FLOAT_MS, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: FLOAT_MS, easing: Easing.inOut(Easing.ease) }),
      ),
      IDLE_FLOATS,
    );
    blink.value = withRepeat(
      withSequence(
        withDelay(BLINK_EVERY_MS - BLINK_MS * 2, withTiming(1, { duration: 0 })),
        withTiming(0.08, { duration: BLINK_MS }),
        withTiming(1, { duration: BLINK_MS }),
      ),
      IDLE_BLINKS,
    );

    return () => {
      cancelAnimation(float);
      cancelAnimation(blink);
      // 멈춘 자리(떠 있거나 눈을 감은 채)에 남지 않게 쉬는 모습으로 돌린다
      float.value = 0;
      blink.value = 1;
    };
  }, [reduceMotion, focused, idleRun]);

  // handle
  const done = () => setBusy(false);

  const play = (trick: Trick) => {
    const end = (finished?: boolean) => {
      'worklet';
      if (finished) runOnJS(done)();
    };
    const t = (to: number, ms: number, easing = EASE_OUT) => withTiming(to, { duration: ms, easing });

    switch (trick) {
      case 'jump':
        y.value = withSequence(t(-34, 165), t(0, 165), t(0, 220, EASE_OUT));
        scaleX.value = withSequence(t(1.04, 165), t(0.94, 165), t(1, 220));
        scaleY.value = withSequence(t(0.96, 165), t(1.06, 165), withTiming(1, { duration: 220 }, end));
        break;
      case 'spin':
        y.value = withSequence(t(-38, 290), t(0, 230), t(0, 130));
        rotate.value = withSequence(t(200, 290), t(360, 230), withTiming(360, { duration: 130 }, end));
        scaleX.value = withSequence(t(1, 290), t(1.06, 230), t(1, 130));
        scaleY.value = withSequence(t(1, 290), t(0.94, 230), t(1, 130));
        break;
      case 'jelly':
        scaleX.value = withSequence(t(1.25, 120), t(0.8, 120), t(1.12, 120), t(0.96, 120), t(1, 120));
        scaleY.value = withSequence(
          t(0.75, 120),
          t(1.2, 120),
          t(0.88, 120),
          t(1.04, 120),
          withTiming(1, { duration: 120 }, end),
        );
        break;
      case 'giggle':
        rotate.value = withSequence(
          t(-12, 90),
          t(10, 90),
          t(-8, 90),
          t(6, 90),
          t(-3, 120),
          withTiming(0, { duration: 120 }, end),
        );
        break;
      case 'wow':
        y.value = withSequence(t(-10, 175, EASE_SPRING), withDelay(315, t(0, 210, EASE_SPRING)));
        scaleX.value = withSequence(t(1.08, 175, EASE_SPRING), withDelay(315, t(1, 210, EASE_SPRING)));
        scaleY.value = withSequence(t(1.08, 175, EASE_SPRING), withDelay(315, t(1, 210, EASE_SPRING)));
        eye.value = withSequence(t(1.35, 175, EASE_SPRING), withDelay(315, t(1, 210, EASE_SPRING)));
        mouthX.value = withSequence(t(0.6, 175, EASE_SPRING), withDelay(315, t(1, 210, EASE_SPRING)));
        mouthY.value = withSequence(
          t(1.9, 175, EASE_SPRING),
          withDelay(315, withTiming(1, { duration: 210, easing: EASE_SPRING }, end)),
        );
        break;
    }
  };

  const handlePress = () => {
    // 재주 하나가 끝나기 전에는 다음 재주를 받지 않는다(데스크탑과 같다)
    if (busy || reduceMotion) return;
    setBusy(true);
    setIdleRun((n) => n + 1);
    rotate.value = 0;
    play(TRICKS[Math.floor(Math.random() * TRICKS.length)]);
  };

  // memorize
  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.value }] }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: y.value },
      { rotate: `${rotate.value}deg` },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scale: eye.value }, { scaleY: blink.value }] }));
  const mouthStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -9 }, { scaleX: mouthX.value }, { scaleY: mouthY.value }],
  }));

  const eyeBase = 'bg-mascot-eye absolute top-[30px] size-[26px] items-center justify-center rounded-full';

  return (
    <Animated.View style={floatStyle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Pressable onPress={handlePress}>
        <Animated.View style={[{ width: 120, height: 104 }, bodyStyle]}>
          <Svg width={26} height={22} style={{ position: 'absolute', bottom: 2, left: 22 }}>
            <Polygon points="0,0 26,0 2.6,22" fill={bodyColor} />
          </Svg>
          <View
            className="bg-mascot dark:bg-mascot-dark absolute inset-x-0 top-0 bottom-3.5 rounded-[34px]"
            style={{ boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.2)' : '0 2px 8px rgba(0,0,0,0.1)' }}
          />
          {[26, 68].map((left) => (
            <Animated.View
              key={left}
              className={eyeBase}
              style={[{ left, borderWidth: 1, borderColor: '#0000001a' }, eyeStyle]}
            >
              <View className="bg-mascot-pupil size-[11px] rounded-full" />
            </Animated.View>
          ))}
          <Animated.View
            className="border-content dark:border-content-dark absolute top-[62px] left-1/2 h-[9px] w-[18px] rounded-b-[18px] border-[2.5px] border-t-0"
            style={mouthStyle}
          />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
