import { use } from 'react';

import { Text, View } from 'react-native';

import { OptionCard } from '@/domain/settings/components/ThemeOptions';
import { I18nContext } from '@/shared/providers/i18n/I18nProvider';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

// 언어 이름은 그 언어로 쓴다(어느 언어로 보든 같은 글자)
const LANGUAGE_OPTIONS: { key: LanguagePreference; glyph: string; label?: string }[] = [
  { key: 'system', glyph: 'Auto' },
  { key: 'ko', glyph: '가', label: '한국어' },
  { key: 'en', glyph: 'Aa', label: 'English' },
];

export default function LanguageOptions() {
  // context
  const { language, onUpdateLanguage } = use(I18nContext);

  // hooks
  const { t } = useTranslation();

  return (
    <View
      className="bg-surface dark:bg-surface-dark rounded-container flex-row justify-center gap-3 p-4"
      accessibilityRole="radiogroup"
      accessibilityLabel={t('settings.language')}
    >
      {LANGUAGE_OPTIONS.map((option) => (
        <OptionCard
          key={option.key}
          label={option.label ?? t('settings.languageSystem')}
          selected={language === option.key}
          onPress={() => onUpdateLanguage(option.key)}
        >
          <Text
            className={cx(
              'text-content dark:text-content-dark font-semibold',
              option.key === 'system' ? 'text-sm' : 'text-xl',
            )}
            accessible={false}
          >
            {option.glyph}
          </Text>
        </OptionCard>
      ))}
    </View>
  );
}
