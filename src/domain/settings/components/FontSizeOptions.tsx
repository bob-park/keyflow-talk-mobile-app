import { Text, View } from 'react-native';

import { OptionCard } from '@/domain/settings/components/ThemeOptions';
import { useStore } from '@/shared/store/rootStore';
import { FONT_SCALE, FONT_SIZES } from '@/utils/fontScale';

import { useTranslation } from 'react-i18next';

export default function FontSizeOptions() {
  // hooks
  const { t } = useTranslation();

  // store
  const fontSize = useStore((state) => state.fontSize);
  const setFontSize = useStore((state) => state.setFontSize);

  return (
    <View className="bg-surface dark:bg-surface-dark rounded-container gap-4 p-4">
      {/* 미리보기는 앱 배율을 따르므로 고르는 즉시 커진다 */}
      <View className="bg-bubble-in dark:bg-bubble-in-dark rounded-container self-start px-3 py-2">
        <Text className="text-content dark:text-content-dark text-sm">{t('settings.fontSizePreview')}</Text>
      </View>
      <View
        className="flex-row justify-center gap-3"
        accessibilityRole="radiogroup"
        accessibilityLabel={t('settings.fontSize')}
      >
        {FONT_SIZES.map((size) => (
          <OptionCard
            key={size}
            label={t(`settings.fontSizes.${size}`)}
            selected={fontSize === size}
            onPress={() => setFontSize(size)}
            labelLines={2}
          >
            {/* 타일 글자는 그 단계의 크기로 고정한다(앱 배율·OS 글자 크기와 무관) */}
            <Text
              className="text-content dark:text-content-dark font-semibold"
              style={{ fontSize: 14 * FONT_SCALE[size] }}
              allowFontScaling={false}
              accessible={false}
            >
              {t('settings.fontSizeSample')}
            </Text>
          </OptionCard>
        ))}
      </View>
    </View>
  );
}
