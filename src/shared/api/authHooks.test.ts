import ky, { HTTPError } from 'ky';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type AuthHandlers, createAuthHooks } from './authHooks.ts';

/** fakeFetch answers each call with the next status and records the Authorization header it saw. */
function setup(statuses: number[], token = 't1', refreshError?: Error) {
  const seen: (string | null)[] = [];
  let refreshCalls = 0;
  const handlers: AuthHandlers = {
    getAccessToken: () => token,
    refreshAccessToken: async () => {
      refreshCalls++;
      await new Promise((r) => setTimeout(r, 10));
      if (refreshError) throw refreshError;
      token = 't2';
      return token;
    },
  };
  const fakeFetch = async (input: RequestInfo | URL) => {
    seen.push((input as Request).headers.get('Authorization'));
    return new Response('{}', { status: statuses.shift() ?? 200 });
  };
  const api = ky.create({ fetch: fakeFetch, hooks: createAuthHooks(() => handlers) });
  return { api, seen, refreshCalls: () => refreshCalls };
}

test('bearer 헤더를 붙인다', async () => {
  const { api, seen } = setup([200]);
  await api.get('https://x.test/a');
  assert.deepEqual(seen, ['Bearer t1']);
});

test('401 이면 한 번 갱신 후 새 토큰으로 재시도', async () => {
  const { api, seen, refreshCalls } = setup([401, 200]);
  const res = await api.get('https://x.test/a');
  assert.equal(res.status, 200);
  assert.equal(refreshCalls(), 1);
  assert.deepEqual(seen, ['Bearer t1', 'Bearer t2']);
});

test('재시도도 401 이면 실패하고 더 갱신하지 않는다', async () => {
  const { api, seen, refreshCalls } = setup([401, 401, 401]);
  await assert.rejects(api.get('https://x.test/a'), HTTPError);
  assert.equal(refreshCalls(), 1);
  assert.equal(seen.length, 2);
});

test('동시 401 은 갱신을 공유', async () => {
  const { api, seen, refreshCalls } = setup([401, 401, 200, 200]);
  await Promise.all([api.get('https://x.test/a'), api.get('https://x.test/b')]);
  assert.equal(refreshCalls(), 1);
  assert.deepEqual(seen.slice(2), ['Bearer t2', 'Bearer t2']);
});

test('명시 Authorization 은 덮지 않는다', async () => {
  const { api, seen } = setup([200]);
  await api.get('https://x.test/a', { headers: { Authorization: 'Bearer explicit' } });
  assert.deepEqual(seen, ['Bearer explicit']);
});

test('갱신 실패 시 그 에러로 reject 하고 갱신은 한 번만', async () => {
  const err = new Error('refresh failed');
  const { api, seen, refreshCalls } = setup([401, 401], 't1', err);
  await assert.rejects(api.get('https://x.test/a'), err);
  assert.equal(refreshCalls(), 1);
  assert.equal(seen.length, 1);
});
