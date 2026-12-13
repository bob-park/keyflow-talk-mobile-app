import type { Attachment, LocalFile } from '@/domain/chat/apis/chat.dto';

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { uploadFiles } from './upload.ts';
import type { UploadDeps } from './upload.ts';

const file = (name: string): LocalFile => ({ uri: `file:///${name}`, name, size: 10, mimeType: 'application/pdf' });
const files = [file('a.png'), file('b.pdf'), file('c.zip')];

/** Fake deps: file i registers as `a{i+1}`; every call is recorded. */
function fakeDeps(overrides: Partial<UploadDeps> = {}) {
  const calls: string[] = [];
  let n = 0;
  const deps: UploadDeps = {
    register: async (f) => {
      n += 1;
      calls.push(`register ${f.name}`);
      return { attachment: { id: `a${n}` } as Attachment, uploadUrl: `https://s3/${n}` };
    },
    put: async (url, f, onProgress) => {
      calls.push(`put ${url} ${f.name}`);
      onProgress(f.size, f.size);
    },
    complete: async (id) => {
      calls.push(`complete ${id}`);
    },
    remove: async (id) => {
      calls.push(`remove ${id}`);
    },
  };
  return { calls, deps: { ...deps, ...overrides } };
}

test('모든 파일을 순서대로 register→put→complete', async () => {
  const { calls, deps } = fakeDeps();
  const progress: string[] = [];
  const result = await uploadFiles(deps, files, (i, id, sent, total) => progress.push(`${i} ${id} ${sent}/${total}`));
  assert.deepEqual(calls, [
    'register a.png',
    'put https://s3/1 a.png',
    'complete a1',
    'register b.pdf',
    'put https://s3/2 b.pdf',
    'complete a2',
    'register c.zip',
    'put https://s3/3 c.zip',
    'complete a3',
  ]);
  assert.deepEqual(progress, ['0 a1 10/10', '1 a2 10/10', '2 a3 10/10']);
  assert.deepEqual(result, { failed: [], failedAt: [] });
});

test('중간 파일 실패 시 그 첨부만 삭제하고 나머지는 계속', async () => {
  const { calls, deps } = fakeDeps();
  const put = deps.put;
  deps.put = async (url, f, onProgress) => {
    if (f.name === 'b.pdf') throw new Error('S3 403');
    return put(url, f, onProgress);
  };
  const result = await uploadFiles(deps, files, () => undefined);
  assert.equal(calls.filter((c) => c === 'remove a2').length, 1);
  assert.equal(calls.filter((c) => c.startsWith('remove')).length, 1);
  assert.ok(calls.includes('complete a3'));
  assert.ok(!calls.includes('complete a2'));
  assert.deepEqual(result, { failed: ['b.pdf'], failedAt: [1] });
});

test('register 실패면 remove 없이 failed 에 이름', async () => {
  const { calls, deps } = fakeDeps({
    register: async () => {
      throw new Error('500');
    },
  });
  const result = await uploadFiles(deps, [file('a.png')], () => undefined);
  assert.ok(!calls.some((c) => c.startsWith('remove')));
  assert.deepEqual(result, { failed: ['a.png'], failedAt: [0] });
});

test('complete 실패도 그 첨부를 삭제한다; 삭제가 실패해도 다음 파일은 계속', async () => {
  const { calls, deps } = fakeDeps();
  const complete = deps.complete;
  deps.complete = async (id) => {
    if (id === 'a1') throw new Error('500');
    return complete(id);
  };
  deps.remove = async (id) => {
    calls.push(`remove ${id}`);
    throw new Error('gone');
  };
  const result = await uploadFiles(deps, files.slice(0, 2), () => undefined);
  assert.ok(calls.includes('remove a1'));
  assert.ok(calls.includes('complete a2'));
  assert.deepEqual(result, { failed: ['a.png'], failedAt: [0] });
});
