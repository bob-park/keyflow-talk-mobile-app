import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parsePreview } from './linkPreview.ts';

void test('og tags win over fallbacks', () => {
  const p = parsePreview(
    `<head><title>Plain</title>
    <meta property="og:title" content="Q4 &amp; beyond"><meta name="twitter:title" content="Tw">
    <meta property="og:description" content=" Goals  "><meta name="description" content="fallback">
    <meta property="og:image" content="/img/a.png"><meta property="og:site_name" content="Example Docs"></head>`,
    'https://example.com/docs/q4',
  );
  assert.deepEqual(p, {
    url: 'https://example.com/docs/q4',
    title: 'Q4 & beyond',
    description: 'Goals',
    imageUrl: 'https://example.com/img/a.png',
    siteName: 'Example Docs',
  });
});

void test('falls back to twitter, then <title> and host', () => {
  const a = parsePreview(
    `<title> Hello &#39;x&#39; </title><meta name="description" content="d">`,
    'https://www.a.com/',
  );
  assert.equal(a?.title, "Hello 'x'");
  assert.equal(a?.description, 'd');
  assert.equal(a?.siteName, 'a.com');
  assert.equal(a?.imageUrl, null);
  const b = parsePreview(
    `<meta name="twitter:title" content="Tw"><meta name="twitter:image" content="//cdn.example.com/b.png">`,
    'https://a.com/',
  );
  assert.equal(b?.title, 'Tw');
  assert.equal(b?.imageUrl, 'https://cdn.example.com/b.png');
});

void test('attribute order, quotes and case do not matter', () => {
  assert.equal(parsePreview("<META content='T' PROPERTY='og:title'>", 'https://a.com/')?.title, 'T');
});

void test('no title means no preview; body is not read', () => {
  assert.equal(parsePreview('<meta name="description" content="d">', 'https://a.com/'), null);
  assert.equal(parsePreview('<body><meta property="og:title" content="late"></body>', 'https://a.com/'), null);
});

void test('trims to 200/300 chars, drops non-http images', () => {
  const p = parsePreview(
    `<meta property="og:title" content="${'t'.repeat(250)}"><meta property="og:description" content="${'d'.repeat(400)}"><meta property="og:image" content="javascript:alert(1)">`,
    'https://a.com/',
  );
  assert.equal(p?.title.length, 200);
  assert.equal(p?.description?.length, 300);
  assert.equal(p?.imageUrl, null);
});

void test('non-ASCII title text does not shift the closing tag', () => {
  assert.equal(parsePreview('<title>İstanbul guide</title>', 'https://a.com/')?.title, 'İstanbul guide');
});

void test('Object.prototype names are not entities', () => {
  const p = parsePreview('<meta property="og:title" content="a &toString; b &valueOf; c">', 'https://a.com/');
  assert.equal(p?.title, 'a &toString; b &valueOf; c');
});

void test('a quoted > does not end the tag; the first value of a key wins', () => {
  assert.equal(parsePreview('<meta content="a > b" property="og:title">', 'https://a.com/')?.title, 'a > b');
  assert.equal(
    parsePreview(
      '<meta property="og:title" content="first"><meta property="og:title" content="second">',
      'https://a.com/',
    )?.title,
    'first',
  );
});

void test('a title decoded from another charset (U+FFFD) gives no preview', () => {
  assert.equal(parsePreview('<title>\uFFFD\uFFFD \uFFFD\uFFFD</title>', 'https://a.co.kr/'), null);
  assert.equal(parsePreview('<meta property="og:title" content="\uFFFDx"><title>ok</title>', 'https://a.com/'), null);
});

void test('an image on a private host is dropped', () => {
  const p = parsePreview(
    '<meta property="og:title" content="T"><meta property="og:image" content="http://192.168.0.1/a.png">',
    'https://a.com/',
  );
  assert.equal(p?.title, 'T');
  assert.equal(p?.imageUrl, null);
  assert.equal(
    parsePreview('<meta property="og:title" content="T"><meta property="og:image" content="/a.png">', 'http://[::1]/')
      ?.imageUrl,
    null,
  );
});

void test('bare values, stray slashes and unclosed tags parse as before', () => {
  assert.equal(parsePreview('<meta property=og:title content=Bare/>', 'https://a.com/')?.title, 'Bare/');
  assert.equal(parsePreview('<meta / property = "og:title"  content = \'x\' />', 'https://a.com/')?.title, 'x');
  assert.equal(parsePreview('<title>no end', 'https://a.com/')?.title, 'no end');
  assert.equal(parsePreview('<TITLE a=">">T</Title><title>second</title>', 'https://a.com/')?.title, 'T');
  assert.equal(parsePreview('<meta property="og:title" content="unclosed', 'https://a.com/')?.title, 'unclosed');
});
