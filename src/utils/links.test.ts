import assert from 'node:assert/strict';
import { test } from 'node:test';

import { firstLink, hostOf, isHttpUrl, isPublicHost, previewLink, siteInitial, splitLinks, withLink } from './links.ts';

void test('splitLinks: plain text is one text part', () => {
  assert.deepEqual(splitLinks('hello'), [{ kind: 'text', value: 'hello' }]);
});

void test('splitLinks: finds several links and keeps the text between', () => {
  assert.deepEqual(splitLinks('a https://a.com b http://b.io/x?y=1 c'), [
    { kind: 'text', value: 'a ' },
    { kind: 'link', value: 'https://a.com' },
    { kind: 'text', value: ' b ' },
    { kind: 'link', value: 'http://b.io/x?y=1' },
    { kind: 'text', value: ' c' },
  ]);
});

void test('splitLinks: trailing punctuation is not part of the link', () => {
  for (const tail of ['.', ',', ')', '!', '?', ').', '"']) {
    const parts = splitLinks(`see https://a.com/x${tail}`);
    assert.deepEqual(parts[1], { kind: 'link', value: 'https://a.com/x' });
    assert.deepEqual(parts[2], { kind: 'text', value: tail });
  }
});

void test('splitLinks: balanced parentheses inside the URL are kept', () => {
  assert.deepEqual(splitLinks('(https://a.com/x_(y))')[1], { kind: 'link', value: 'https://a.com/x_(y)' });
});

void test('splitLinks: other schemes and bare hosts stay text', () => {
  for (const s of ['javascript:alert(1)', 'file:///etc/passwd', 'mailto:a@b.c', 'www.a.com', 'ftp://a.com']) {
    assert.deepEqual(splitLinks(s), [{ kind: 'text', value: s }]);
  }
});

void test('splitLinks: parts join back to the input', () => {
  const s = 'x https://a.com). y';
  assert.equal(
    splitLinks(s)
      .map((p) => p.value)
      .join(''),
    s,
  );
});

void test('isHttpUrl', () => {
  assert.equal(isHttpUrl('https://a.com'), true);
  assert.equal(isHttpUrl('http://a.com'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('not a url'), false);
});

void test('firstLink returns the first http(s) link or null', () => {
  assert.equal(firstLink('see https://a.com/x, then https://b.com'), 'https://a.com/x');
  assert.equal(firstLink('no links here'), null);
  assert.equal(firstLink(''), null);
});

void test('withLink sets the first link and keeps other keys', () => {
  assert.deepEqual(withLink({ clientId: 'c1' }, 'see https://a.com and https://b.com'), {
    clientId: 'c1',
    link: 'https://a.com',
  });
});

void test('withLink drops a stale link and keeps other keys', () => {
  assert.deepEqual(withLink({ clientId: 'c1', link: 'https://a.com', x: 1 }, 'no link now'), { clientId: 'c1', x: 1 });
});

void test('withLink: nothing in, nothing out', () => {
  assert.equal(withLink(null, 'plain'), null);
  assert.deepEqual(withLink(null, 'https://a.com'), { link: 'https://a.com' });
});

void test('previewLink uses metadata.link only while the text still has it', () => {
  const text = 'https://a.com then https://b.com';
  assert.equal(previewLink({ link: 'https://b.com' }, text), 'https://b.com');
  assert.equal(previewLink({ link: 'https://gone.com' }, text), 'https://a.com');
  assert.equal(previewLink({ link: 'javascript:alert(1)' }, text), 'https://a.com');
  assert.equal(previewLink({ link: 42 }, text), 'https://a.com');
  assert.equal(previewLink(null, text), 'https://a.com');
  assert.equal(previewLink({ link: 'https://a.com' }, 'edited, no link'), null);
});

void test('hostOf and siteInitial', () => {
  assert.equal(hostOf('https://www.example.com/a?b'), 'example.com');
  assert.equal(siteInitial('https://www.example.com/a'), 'E');
  assert.equal(siteInitial('https://127.0.0.1:8080/'), '1');
  assert.equal(hostOf('not a url'), 'not a url');
  assert.equal(siteInitial(''), '?');
});

void test('isPublicHost: public names and addresses pass', () => {
  for (const h of [
    'example.com',
    'www.naver.com',
    '8.8.8.8',
    '172.32.0.1',
    '100.128.0.1',
    '[2606:4700::1111]',
    'a.com.',
  ]) {
    assert.equal(isPublicHost(h), true, h);
  }
});

void test('isPublicHost: local names and private ranges are refused', () => {
  for (const h of [
    'localhost',
    'LOCALHOST',
    'printer.local',
    'intranet',
    'app.localhost',
    '0.0.0.0',
    '10.1.2.3',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.0.10',
    '100.64.0.1',
    '[::1]',
    '[::]',
    '[fc00::1]',
    '[fd12:3456::1]',
    '[fe80::1]',
    '[::ffff:c0a8:101]',
  ]) {
    assert.equal(isPublicHost(h), false, h);
  }
});

void test('isPublicHost: works on what URL normalizes odd IPv4 forms to', () => {
  assert.equal(isPublicHost(new URL('http://0x7f.1/').hostname), false);
  assert.equal(isPublicHost(new URL('http://3232235777/').hostname), false);
  assert.equal(isPublicHost(new URL('http://[::ffff:192.168.1.1]/').hostname), false);
});
