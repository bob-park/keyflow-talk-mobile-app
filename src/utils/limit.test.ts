import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createLimiter } from './limit.ts';

void test('createLimiter keeps at most n tasks in flight and runs them all', async () => {
  const limit = createLimiter(2);
  let active = 0;
  let peak = 0;
  const task = (v: number) => async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return v;
  };

  const results = await Promise.all([1, 2, 3, 4, 5].map((v) => limit(task(v))));

  assert.deepEqual(results, [1, 2, 3, 4, 5]);
  assert.equal(peak, 2);
});

void test('createLimiter frees the slot when a task fails', async () => {
  const limit = createLimiter(1);
  await assert.rejects(limit(() => Promise.reject(new Error('boom'))));
  assert.equal(await limit(() => Promise.resolve('ok')), 'ok');
});
