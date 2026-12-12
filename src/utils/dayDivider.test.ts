import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayDividerLabel, dayKey } from './dayDivider.ts';

// Mirrors the `time` block of src/shared/i18n/{en,ko}.ts (node --test can't import them).
const ko = {
  time: {
    justNow: '방금 전',
    minutesAgo: (n: number) => `${n}분 전`,
    hoursAgo: (n: number) => `${n}시간 전`,
    daysAgo: (n: number) => `${n}일 전`,
    weekdays: ['일', '월', '화', '수', '목', '금', '토'],
  },
};
const en = {
  time: {
    justNow: 'just now',
    minutesAgo: (n: number) => `${n}m ago`,
    hoursAgo: (n: number) => `${n}h ago`,
    daysAgo: (n: number) => `${n}d ago`,
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
};

void test('dayKey uses the server offset', () => {
  assert.equal(dayKey(new Date('2026-11-08T15:00:00Z')), '2026-11-09');
  assert.equal(dayKey(new Date('2026-11-08T14:59:59Z')), '2026-11-08');
});

void test('dayDividerLabel', () => {
  const d = new Date('2026-11-09T12:00:00+09:00');
  assert.equal(dayDividerLabel(d, ko.time.weekdays), '2026-11-09 (월)');
  assert.equal(dayDividerLabel(d, en.time.weekdays), '2026-11-09 (Mon)');
});

void test('an invalid date has no day and no label', () => {
  const bad = new Date('garbage');
  assert.equal(dayKey(bad), '');
  assert.equal(dayDividerLabel(bad, en.time.weekdays), '');
});
