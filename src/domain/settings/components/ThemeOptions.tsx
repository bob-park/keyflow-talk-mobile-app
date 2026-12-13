import { use } from 'react';

import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Polygon, Rect } from 'react-native-svg';

import { ThemeContext, ThemePreference } from '@/shared/providers/theme/ThemeProvider';

import cx from 'classnames';
import { useTranslation } from 'react-i18next';

const THEME_OPTIONS: { key: ThemePreference; label: string }[] = [
  { key: 'system', label: 'settings.themeSystem' },
  { key: 'light', label: 'settings.themeLight' },
  { key: 'dark', label: 'settings.themeDark' },
];

// 미리보기는 그 테마의 색으로 고정한다(앱이 어느 테마든 같은 그림). 값은 Astryx body / accent.
const LIGHT = { body: '#f1f1f1', ink: '#000000', bar: '#1b1b1b' };
const DARK = { body: '#1b1b1b', ink: '#ffffff', bar: '#f1f1f1' };

/** 테마를 작은 화면 그림으로 보여 준다. system 은 대각선으로 반씩. */
const ThemePreview = ({ theme }: Readonly<{ theme: ThemePreference }>) => {
  const base = theme === 'dark' ? DARK : LIGHT;

  return (
    <Svg width="100%" height="100%" viewBox="0 0 74 48" preserveAspectRatio="none">
      <Rect width={74} height={48} fill={base.body} />
      <Rect x={8} y={8} width={26} height={5} rx={2.5} fill={base.ink} opacity={0.5} />
      <Rect x={8} y={26} width={58} height={14} rx={4} fill={base.bar} opacity={0.35} />
      {theme === 'system' && (
        <>
          <Defs>
            <ClipPath id="half">
              <Polygon points="74,0 74,48 0,48" />
            </ClipPath>
          </Defs>
          <G clipPath="url(#half)">
            <Rect width={74} height={48} fill={DARK.body} />
            <Rect x={8} y={26} width={58} height={14} rx={4} fill={DARK.bar} opacity={0.35} />
          </G>
        </>
      )}
    </Svg>
  );
};

interface OptionCardProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  /** 큰 글자에서 라벨이 좁은 칸을 넘칠 때 늘린다 */
  labelLines?: number;
}

/** 미리보기 + 라벨 선택 카드 한 칸. radiogroup 안에 둔다. */
export function OptionCard({ label, selected, onPress, children, labelLines = 1 }: Readonly<OptionCardProps>) {
  return (
    <TouchableOpacity
      className="max-w-32 flex-1 items-center gap-2"
      // -translate-y-0.5(=1.75px) 를 클래스로 두면 CSS 변수 범위가 생겨 글자 크기 변경이 다시 그려질 때까지 안 닿는다
      style={{ transform: [{ translateY: selected ? -1.75 : 0 }] }}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <View
        className={cx(
          'bg-body dark:bg-body-dark rounded-element aspect-[74/48] max-h-20 w-full items-center justify-center overflow-hidden border-2',
          {
            'border-accent dark:border-accent-dark': selected,
            'border-divider dark:border-divider-dark': !selected,
          },
        )}
      >
        {children}
      </View>
      <Text
        className={cx('text-center text-sm', {
          'text-content dark:text-content-dark font-semibold': selected,
          'text-content-secondary dark:text-content-secondary-dark font-medium': !selected,
        })}
        numberOfLines={labelLines}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default function ThemeOptions() {
  // context
  const { theme, onUpdateTheme } = use(ThemeContext);

  // hooks
  const { t } = useTranslation();

  return (
    <View
      className="bg-surface dark:bg-surface-dark rounded-container flex-row justify-center gap-3 p-4"
      accessibilityRole="radiogroup"
      accessibilityLabel={t('settings.theme')}
    >
      {THEME_OPTIONS.map((option) => (
        <OptionCard
          key={option.key}
          label={t(option.label)}
          selected={theme === option.key}
          onPress={() => onUpdateTheme(option.key)}
        >
          <ThemePreview theme={option.key} />
        </OptionCard>
      ))}
    </View>
  );
}
