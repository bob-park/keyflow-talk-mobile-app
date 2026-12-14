import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isWideWidth, isWindowed } from './layout.ts';

void test('isWideWidth: 840pt and up is the wide (desktop-like) layout', () => {
  assert.equal(isWideWidth(839), false);
  assert.equal(isWideWidth(840), true);
  // unfolded foldables (~880dp)
  assert.equal(isWideWidth(882), true);
  // 13" iPad portrait
  assert.equal(isWideWidth(1024), true);
  // iPad mini / 11" portrait
  assert.equal(isWideWidth(744), false);
  assert.equal(isWideWidth(834), false);
});

void test('isWindowed: the app window is smaller than the screen (iPadOS windows, Split View)', () => {
  const screen = { width: 1376, height: 1032 };
  assert.equal(isWindowed({ width: 1376, height: 1032 }, screen), false);
  assert.equal(isWindowed({ width: 957, height: 700 }, screen), true);
  // Split View: full height, part of the width
  assert.equal(isWindowed({ width: 688, height: 1032 }, screen), true);
  // sub-point rounding is not a window
  assert.equal(isWindowed({ width: 1375.5, height: 1032 }, screen), false);
});
