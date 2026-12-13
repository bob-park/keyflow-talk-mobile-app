const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

module.exports = withNativewind(config, {
  // 글자 크기 배율: ThemeProvider 가 런타임에 덮어쓰도록 인라인하지 않는다 (src/utils/fontScale.ts BASE 와 같은 목록)
  inlineVariables: {
    exclude: ['--text-xs', '--text-sm', '--text-base', '--text-lg', '--text-xl', '--text-2xl'],
  },
});
