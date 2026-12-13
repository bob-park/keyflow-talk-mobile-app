import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createThrottle } from './throttle.ts';

/** A fake clock: `run(ms)` moves time forward and fires due timers. */
function fakeClock() {
  let now = 0;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let next = 1;
  return {
    now: () => now,
    schedule: (fn: () => void, ms: number) => {
      const id = next++;
      timers.push({ at: now + ms, fn, id });
      return () => {
        timers = timers.filter((t) => t.id !== id);
      };
    },
    run: (ms: number) => {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.fn());
    },
  };
}

void test('createThrottle fires at once, then once more with the latest value at the end of the window', () => {
  const clock = fakeClock();
  const fired: string[] = [];
  const t = createThrottle<string>(1000, (v) => fired.push(v), clock);

  t.push('1');
  assert.deepEqual(fired, ['1']);
  clock.run(200);
  t.push('2');
  clock.run(200);
  t.push('3');
  assert.deepEqual(fired, ['1']);
  clock.run(600);
  assert.deepEqual(fired, ['1', '3']);
});

void test('createThrottle keeps firing in a steady stream (no starving debounce)', () => {
  const clock = fakeClock();
  const fired: string[] = [];
  const t = createThrottle<string>(1000, (v) => fired.push(v), clock);

  for (let i = 0; i < 25; i++) {
    t.push(String(i));
    clock.run(100);
  }
  assert.ok(fired.length >= 3, `fired ${fired.length}`);
});

void test('createThrottle flush sends the pending value now; cancel drops it', () => {
  const clock = fakeClock();
  const fired: string[] = [];
  const t = createThrottle<string>(1000, (v) => fired.push(v), clock);

  t.push('1');
  t.push('2');
  t.flush();
  assert.deepEqual(fired, ['1', '2']);
  clock.run(2000);
  assert.deepEqual(fired, ['1', '2'], 'nothing left after a flush');
  t.flush();
  assert.deepEqual(fired, ['1', '2'], 'flush with nothing pending is a no-op');

  clock.run(2000);
  t.push('3');
  t.push('4');
  t.cancel();
  clock.run(2000);
  assert.deepEqual(fired, ['1', '2', '3']);
});
