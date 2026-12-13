import { useMemo } from 'react';

import type { TimeDict } from '@/utils/relativeTime';

import { useTranslation } from 'react-i18next';

/** `relativeTime` 과 `dayDividerLabel` 이 읽는 i18next `time.*` 문구 */
export default function useTimeDict(): TimeDict {
  // hooks
  const { t } = useTranslation();

  // memorize
  return useMemo<TimeDict>(
    () => ({
      justNow: t('time.justNow'),
      minutesAgo: (n) => t('time.minutesAgo', { n }),
      hoursAgo: (n) => t('time.hoursAgo', { n }),
      daysAgo: (n) => t('time.daysAgo', { n }),
      weekdays: t('time.weekdays', { returnObjects: true }) as string[],
    }),
    [t],
  );
}
