import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activeTypers, createTypingSender } from './typing.ts';

/** A clock the test moves by hand; `tick` runs what came due. */
function fakeClock() {
  let now = 0;
  let timers: { at: number; fn: () => void }[] = [];
  return {
    now: () => now,
    schedule: (fn: () => void, ms: number) => {
      const timer = { at: now + ms, fn };
      timers.push(timer);
      return () => {
        timers = timers.filter((t) => t !== timer);
      };
    },
    tick: (ms: number) => {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      for (const t of due) t.fn();
    },
  };
}

const sender = () => {
  const sent: boolean[] = [];
  const clock = fakeClock();
  return { sent, clock, s: createTypingSender((typing) => sent.push(typing), clock) };
};

void test('activeTypers: drops entries older than 10 s and keeps the order they were marked in', () => {
  assert.deepEqual(activeTypers({ c: 12_000, a: 1_000, b: 5_001 }, 15_000), ['c', 'b']);
  // `a` started first and has just sent `true` again: still first, so the shown name doesn't flip on every resend.
  assert.deepEqual(activeTypers({ a: 9_000, b: 6_000 }, 10_000), ['a', 'b']);
  assert.deepEqual(activeTypers({ a: 1_000 }, 11_000), []);
  assert.deepEqual(activeTypers({ a: 1_000 }, 10_999), ['a']);
  assert.deepEqual(activeTypers(undefined, 0), []);
});

void test('typing sender: the first keystroke sends true once', () => {
  const { sent, s } = sender();
  s.input('h');
  s.input('he');
  assert.deepEqual(sent, [true]);
});

void test('typing sender: re-sends true every 4 s while typing continues', () => {
  const { sent, clock, s } = sender();
  s.input('a');
  clock.tick(3_999);
  s.input('ab');
  assert.deepEqual(sent, [true]);
  clock.tick(1);
  s.input('abc');
  assert.deepEqual(sent, [true, true]);
});

void test('typing sender: 5 s without input sends false', () => {
  const { sent, clock, s } = sender();
  s.input('a');
  clock.tick(4_999);
  assert.deepEqual(sent, [true]);
  clock.tick(1);
  assert.deepEqual(sent, [true, false]);
});

void test('typing sender: typing again after going idle sends true again', () => {
  const { sent, clock, s } = sender();
  s.input('a');
  clock.tick(5_000);
  s.input('ab');
  assert.deepEqual(sent, [true, false, true]);
});

void test('typing sender: emptying the input or stop() sends false once', () => {
  const { sent, clock, s } = sender();
  s.input('a');
  s.input('');
  s.stop();
  clock.tick(10_000);
  assert.deepEqual(sent, [true, false]);
});

void test('typing sender: stop() without typing sends nothing', () => {
  const { sent, s } = sender();
  s.stop();
  assert.deepEqual(sent, []);
});
