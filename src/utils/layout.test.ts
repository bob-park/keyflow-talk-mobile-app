import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isWideWidth } from './layout.ts';

void test('isWideWidth: 900pt and up is the wide (desktop-like) layout', () => {
  assert.equal(isWideWidth(899), false);
  assert.equal(isWideWidth(900), true);
  // 13" iPad portrait
  assert.equal(isWideWidth(1024), true);
  // iPad mini / 11" portrait
  assert.equal(isWideWidth(744), false);
  assert.equal(isWideWidth(834), false);
});
