import type { Paged } from '@/shared/api/common.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextUserPage, uniqueUsers } from './users.ts';

const page = (number: number, totalPages: number): Paged<unknown> => ({
  content: [],
  page: { size: 25, number, totalElements: totalPages * 25, totalPages },
});

void test('nextUserPage moves on until the last page', () => {
  assert.equal(nextUserPage(page(0, 3)), 1);
  assert.equal(nextUserPage(page(2, 3)), undefined);
  assert.equal(nextUserPage(page(0, 0)), undefined);
});

void test('uniqueUsers drops me and repeats, keeping order', () => {
  const users = [{ id: 'a' }, { id: 'me' }, { id: 'b' }, { id: 'a' }];
  assert.deepEqual(uniqueUsers(users, 'me'), [{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(uniqueUsers(users), [{ id: 'a' }, { id: 'me' }, { id: 'b' }]);
});
