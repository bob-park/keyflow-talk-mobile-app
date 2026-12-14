import { ConfigContext, ExpoConfig } from 'expo/config';

import { version } from './package.json';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'KeyFlow Talk',
  slug: 'keyflow-talk',
  version,
  // Tablets rotate; phones stay portrait (iOS below, Android in usePhonePortraitLock).
  orientation: 'default',
  icon: './assets/images/icon.png',
  scheme: 'com.malgn.keyflow-talk',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    icon: './assets/images/icon.png',
    bundleIdentifier: 'com.malgn.keyflow-talk',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      UIBackgroundModes: ['remote-notification'],
      UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait'],
      'UISupportedInterfaceOrientations~ipad': [
        'UIInterfaceOrientationPortrait',
        'UIInterfaceOrientationPortraitUpsideDown',
        'UIInterfaceOrientationLandscapeLeft',
        'UIInterfaceOrientationLandscapeRight',
      ],
    },
  },
  android: {
    package: 'com.malgn.keyflowtalk',
    adaptiveIcon: {
      backgroundColor: '#161616',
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
    // 지원 언어를 알려야 iOS 가 붙여넣기 메뉴 같은 시스템 UI 를 기기 언어(한국어)로 띄운다
    ['expo-localization', { supportedLocales: ['ko', 'en'] }],
    [
      'expo-splash-screen',
      {
        // body 색 배경만: 로고는 이어지는 AnimateAppLoader 가 그린다(완성 로고가 먼저 보였다 사라지는 깜빡임 방지).
        // iOS 는 투명 이미지: 이미지가 없으면 플러그인이 배경색을 스토리보드에 넣지 않고 systemBackground(흰/검정)로 남긴다.
        // Android 12+ 는 시스템이 아이콘을 잠깐 보여 주므로 이미지를 둔다.
        backgroundColor: '#f1f1f1',
        dark: { backgroundColor: '#1b1b1b' },
        ios: {
          image: './assets/images/splash-blank.png',
          imageWidth: 1,
        },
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
