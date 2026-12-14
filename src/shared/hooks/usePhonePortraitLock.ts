import { useEffect } from 'react';

import { Platform } from 'react-native';

import * as Device from 'expo-device';
import * as ScreenOrientation from 'expo-screen-orientation';

/**
 * Mount once at the root: Android phones stay portrait, tablets rotate. Android has no per-device config for this;
 * iOS does it natively (`UISupportedInterfaceOrientations` vs `~ipad` in app.config.ts).
 */
export default function usePhonePortraitLock() {
  useEffect(() => {
    if (Platform.OS !== 'android' || Device.deviceType === Device.DeviceType.TABLET) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
}
