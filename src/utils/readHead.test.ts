import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readHead } from './readHead.ts';

function streamOf(parts: string[], onCancel?: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller: ReadableStreamDefaultController<Uint8Array>) {
      if (i < parts.length) controller.enqueue(encoder.encode(parts[i++]));
      else controller.close();
    },
    cancel: onCancel,
  });
}

void test('readHead returns the whole body when it is under the limit', async () => {
  assert.equal(await readHead(streamOf(['<head>', '</head>']), 100), '<head></head>');
});

void test('readHead cuts at maxBytes across chunks and cancels the rest', async () => {
  let cancelled = false;
  const head = await readHead(
    streamOf(['abcd', 'efgh', 'ijkl', 'never read'], () => (cancelled = true)),
    6,
  );
  assert.equal(head, 'abcdef');
  assert.equal(cancelled, true);
});

void test('readHead counts UTF-8 bytes, not characters', async () => {
  // '가' is 3 bytes: 6 bytes is exactly two of them, 7 leaves a stray byte that decodes to U+FFFD.
  assert.equal(await readHead(streamOf(['가나다']), 6), '가나');
  assert.equal(await readHead(streamOf(['가나다']), 7), '가나�');
});
