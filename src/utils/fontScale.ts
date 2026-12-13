export type FontSize = 'small' | 'default' | 'large' | 'xlarge';

export const FONT_SIZES: readonly FontSize[] = ['small', 'default', 'large', 'xlarge'];

export const FONT_SCALE: Record<FontSize, number> = { small: 0.9, default: 1, large: 1.1, xlarge: 1.2 };

// Tailwind 기본 rem 값 × react-native-css rem(14). metro.config.js 의 inlineVariables.exclude 와 이름을 맞춘다
export const BASE: Record<`--${string}`, number> = {
  '--text-xs': 10.5,
  '--text-sm': 12.25,
  '--text-base': 14,
  '--text-lg': 15.75,
  '--text-xl': 17.5,
  '--text-2xl': 21,
};

export function toFontSize(value: unknown): FontSize {
  return FONT_SIZES.includes(value as FontSize) ? (value as FontSize) : 'default';
}

export function textVars(scale: number): Record<`--${string}`, number> {
  return Object.fromEntries(Object.entries(BASE).map(([name, px]) => [name, px * scale]));
}
