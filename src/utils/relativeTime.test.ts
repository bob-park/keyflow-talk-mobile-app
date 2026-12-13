import assert from 'node:assert/strict';
import { test } from 'node:test';

import { absoluteTime, parseServerDate, relativeTime, serverClock, toServerDate } from './relativeTime.ts';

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

const now = new Date('2026-11-09T12:00:00+09:00');
const ago = (ms: number) => new Date(now.getTime() - ms);
const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

void test('parseServerDate assumes the server offset when none is given', () => {
  assert.equal(parseServerDate('2026-11-09T10:00:00').toISOString(), '2026-11-09T01:00:00.000Z');
  assert.equal(parseServerDate('2026-11-09T10:00:00.123').toISOString(), '2026-11-09T01:00:00.123Z');
  assert.equal(parseServerDate('2026-11-09T10:00:00Z').toISOString(), '2026-11-09T10:00:00.000Z');
  assert.equal(parseServerDate('2026-11-09T10:00:00-05:00').toISOString(), '2026-11-09T15:00:00.000Z');
});

void test('relativeTime boundaries (ko)', () => {
  const t = ko.time;
  assert.equal(relativeTime(ago(59 * S), now, t), '방금 전');
  assert.equal(relativeTime(ago(60 * S), now, t), '1분 전');
  assert.equal(relativeTime(ago(59 * M + 59 * S), now, t), '59분 전');
  assert.equal(relativeTime(ago(60 * M), now, t), '1시간 전');
  assert.equal(relativeTime(ago(23 * H + 59 * M), now, t), '23시간 전');
  assert.equal(relativeTime(ago(24 * H), now, t), '1일 전');
  assert.equal(relativeTime(ago(6 * D + 23 * H), now, t), '6일 전');
  assert.equal(relativeTime(ago(7 * D), now, t), '11.02(월)');
  const jan5 = new Date('2026-01-05T12:00:00+09:00');
  assert.equal(relativeTime(new Date('2025-12-30T12:00:00+09:00'), jan5, t), '6일 전');
  assert.equal(relativeTime(new Date('2025-12-01T12:00:00+09:00'), jan5, t), '2025.12.01(월)');
});

void test('relativeTime (en)', () => {
  assert.equal(relativeTime(ago(10 * S), now, en.time), 'just now');
  assert.equal(relativeTime(ago(3 * M), now, en.time), '3m ago');
  assert.equal(relativeTime(ago(5 * H), now, en.time), '5h ago');
  assert.equal(relativeTime(ago(2 * D), now, en.time), '2d ago');
  assert.equal(relativeTime(ago(7 * D), now, en.time), '11.02(Mon)');
});

void test('absoluteTime formats at the server offset', () => {
  assert.equal(absoluteTime(new Date('2026-11-08T23:05:00Z')), '2026-11-09 08:05');
});

void test('an invalid date formats as empty instead of throwing', () => {
  const bad = parseServerDate('garbage');
  assert.equal(serverClock(bad), '');
  assert.equal(absoluteTime(bad), '');
  assert.equal(relativeTime(bad, now, en.time), '');
  assert.equal(relativeTime(now, bad, en.time), '');
});

void test('toServerDate writes the server format parseServerDate reads back', () => {
  const d = new Date('2026-11-09T01:02:03.456Z');
  assert.equal(toServerDate(d), '2026-11-09T10:02:03.456');
  assert.equal(parseServerDate(toServerDate(d)).getTime(), d.getTime());
});
