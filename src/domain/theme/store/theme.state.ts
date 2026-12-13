import { ThemePreference } from '@/shared/providers/theme/ThemeProvider';
import { FontSize } from '@/utils/fontScale';

type ThemeState = {
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
};

export type { ThemeState };
