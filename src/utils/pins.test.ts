import assert from 'node:assert/strict';
import { test } from 'node:test';

import { prunePinned, togglePin } from './pins.ts';

void test('togglePin puts a newly pinned room first', () => {
  assert.deepEqual(togglePin(['a'], 'b', true), ['b', 'a']);
});

void test('togglePin leaves an already pinned room where it is', () => {
  assert.deepEqual(togglePin(['a', 'b'], 'a', true), ['a', 'b']);
});

void test('togglePin removes an unpinned room', () => {
  assert.deepEqual(togglePin(['a', 'b'], 'a', false), ['b']);
});

void test('prunePinned drops rooms that are gone', () => {
  assert.deepEqual(prunePinned(['a', 'b', 'c'], ['b']), ['a', 'c']);
});
