import { Text, View } from 'react-native';

import cx from 'classnames';

/** 데스크톱 `section-head`: "/ label ────" */
export default function SectionHead({ label, sticky }: Readonly<{ label: string; sticky?: boolean }>) {
  return (
    <View
      className={cx('flex-row items-center gap-2 pt-2.5 pb-1', sticky && 'bg-body dark:bg-body-dark')}
      accessibilityRole="header"
    >
      <Text className="text-slash dark:text-slash-dark text-xs font-normal" accessible={false}>
        /
      </Text>
      <Text className="text-content dark:text-content-dark text-xs font-semibold tabular-nums">{label}</Text>
      <View className="bg-divider dark:bg-divider-dark h-px flex-1" />
    </View>
  );
}
