import { useEffect, useState } from 'react';

import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import * as SplashScreen from 'expo-splash-screen';

import KeyflowLogo from '@/shared/components/logo/KeyflowLogo';

import { useTranslation } from 'react-i18next';

SplashScreen.preventAutoHideAsync().catch(() => {});

const NAME_FADE_MS = 200;
// 로고가 끝나고 이만큼 뒤 오버레이를 내린다(이름 fade-in 이 끝나는 시점).
const HOLD_MS = 200;
const OVERLAY_FADE_MS = 300;
const REDUCED_MOTION_HOLD_MS = 400;

/**
 * 네이티브 스플래시(body 색 배경만)를 오버레이가 그려지자마자 내리고, 같은 배경 위에서 K 로고가 그려진 뒤 앱 이름이 뜨고 오버레이가 사라진다.
 * 앱은 오버레이 아래에서 이미 그려지고 있다. reduce motion 이면 정적 로고로 잠깐 보여 주고 넘어간다.
 */
export default function AnimateAppLoader({ children }: Readonly<{ children: React.ReactNode }>) {
  // state
  const [isOverlayVisible, setIsOverlayVisible] = useState<boolean>(true);

  // hooks
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const nameOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const overlayOpacity = useSharedValue(1);

  // useEffect
  useEffect(() => {
    if (reduceMotion) {
      setTimeout(() => setIsOverlayVisible(false), REDUCED_MOTION_HOLD_MS);
    }
  }, []);

  // handle
  // 오버레이가 실제로 그려진 뒤 네이티브 스플래시를 내려야 그 사이 빈(흰) 프레임이 보이지 않는다.
  const handleOverlayLayout = () => {
    SplashScreen.hideAsync().catch(() => {});
  };

  const handleLogoEnd = () => {
    nameOpacity.value = withTiming(1, { duration: NAME_FADE_MS });

    setTimeout(() => {
      overlayOpacity.value = withTiming(0, { duration: OVERLAY_FADE_MS }, (finished) => {
        if (finished) scheduleOnRN(setIsOverlayVisible, false);
      });
    }, HOLD_MS);
  };

  const nameStyle = useAnimatedStyle(() => ({ opacity: nameOpacity.value }));
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));

  return (
    <View className="flex-1">
      {children}
      {isOverlayVisible && (
        <Animated.View
          className="bg-body dark:bg-body-dark items-center justify-center gap-3.5"
          style={[StyleSheet.absoluteFill, overlayStyle]}
          onLayout={handleOverlayLayout}
        >
          <KeyflowLogo size={84} animated={!reduceMotion} onAnimationEnd={handleLogoEnd} />
          <Animated.View style={nameStyle}>
            <Text className="text-content dark:text-content-dark text-[17px] font-semibold">{t('app.name')}</Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}
