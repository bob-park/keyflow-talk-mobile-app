import { useEffect, useRef, useState } from 'react';

import { Animated, Text, View } from 'react-native';

import * as SplashScreen from 'expo-splash-screen';

import SplashLottie from '@/assets/lotties/splash-lottie.json';
import delay from '@/utils/delay';

import cx from 'classnames';
import LottieView from 'lottie-react-native';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AnimatedSplashScreen({ children }: Readonly<{ children: React.ReactNode }>) {
  // ref
  const animation = useRef<Animated.Value>(new Animated.Value(1)).current;

  // state
  const [isAppReady, setIsAppReady] = useState<boolean>(false);

  // useEffect
  useEffect(() => {
    Animated.timing(animation, {
      toValue: 0,
      duration: 2_000,
      useNativeDriver: true,
    }).start(() => setIsAppReady(true));
  }, []);

  return (
    <View className="flex-1">
      {isAppReady ? (
        children
      ) : (
        <Animated.View
          className={cx('bg-body dark:bg-body-dark flex size-full flex-col items-center justify-center')}
          style={{ opacity: animation }}
          pointerEvents="none"
        >
          <LottieView style={{ width: 150, height: 150 }} source={SplashLottie} autoPlay loop />

          <View className="">
            <Text className="text-content dark:text-content-dark text-4xl font-semibold">Template</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

export default function AnimateAppLoader({ children }: Readonly<{ children: React.ReactNode }>) {
  // state
  const [isSplashReady, setIsSplashReady] = useState<boolean>(false);

  // useEffect
  useEffect(() => {
    async function prepare() {
      await SplashScreen.hideAsync();

      await delay(1_000);

      setIsSplashReady(true);
    }

    prepare();
  }, []);

  if (!isSplashReady) {
    return null;
  }

  return <AnimatedSplashScreen>{children}</AnimatedSplashScreen>;
}
