import { ConfigContext, ExpoConfig } from 'expo/config';

import { version } from './package.json';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'keyflow-talk',
  slug: 'keyflow-talk',
  version,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'com.malgn.keyflow-talk',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    icon: './assets/expo.icon',
    bundleIdentifier: 'com.malgn.keyflow-talk',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      UIBackgroundModes: ['remote-notification'],
    },
  },
  android: {
    package: 'com.malgn.keyflowtalk',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: ['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION'],
    predictiveBackGestureEnabled: false,
    googleServicesFile: './google-services.json',
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#208AEF',
        android: {
          image: './assets/images/splash-icon.png',
          imageWidth: 76,
        },
      },
    ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: 'Allow ${PRODUCT_NAME} to use your location.',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
        },
        ios: {
          infoPlist: {
            NSAppTransportSecurity: {
              NSAllowsArbitraryLoads: true,
            },
          },
        },
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/icon.png',
        enableBackgroundRemoteNotifications: true,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission: 'Allow $(PRODUCT_NAME) to access your microphone.',
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Allow $(PRODUCT_NAME) to access your photos to send them in chats.',
        cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to take photos for chats.',
        microphonePermission: false,
      },
    ],
    'expo-font',
    'expo-secure-store',
    'expo-asset',
    'expo-image',
    'expo-status-bar',
    'expo-web-browser',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    router: {},
    eas: {
      projectId: 'cc8f42a8-2718-4fa2-a737-5a180db5b38a',
    },
    auth: {
      host: process.env.AUTHORIZATION_HOST,
      clientId: process.env.AUTHORIZATION_CLIENT_ID,
      clientSecret: process.env.AUTHORIZATION_CLIENT_SECRET,
    },
  },
});
