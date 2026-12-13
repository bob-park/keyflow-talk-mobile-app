import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE, FONT_SCALE, FONT_SIZES, textVars, toFontSize } from './fontScale.ts';

void test('toFontSize keeps known values and falls back to default', () => {
  assert.equal(toFontSize('large'), 'large');
  assert.equal(toFontSize('huge'), 'default');
  assert.equal(toFontSize(undefined), 'default');
});

void test('FONT_SCALE matches the chosen steps', () => {
  assert.deepEqual(FONT_SCALE, { small: 0.9, default: 1, large: 1.1, xlarge: 1.2 });
  assert.deepEqual(FONT_SIZES, ['small', 'default', 'large', 'xlarge']);
});

// line-height 는 글자 크기(em)에 곱하는 비율이라 크기만 바꾸면 함께 커진다. 같이 곱하면 두 번 커진다
void test('textVars scales sizes and leaves line height to follow em', () => {
  const v = textVars(1.5);
  assert.equal(v['--text-sm'], BASE['--text-sm'] * 1.5);
  assert.equal(v['--text-sm--line-height'], undefined);
  assert.deepEqual(textVars(1), BASE);
});
