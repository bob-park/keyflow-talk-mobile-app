# 링크 미리보기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 링크가 든 TEXT 메시지 아래에 링크된 페이지의 미리보기 카드(데스크톱과 같은 큰 카드)를 보여 준다.

**Architecture:** 앱이 페이지를 직접 받아(`fetch`, 토큰 없음) `<head>` 를 순수 함수로 읽는다. React Query 로 링크마다 앱 실행 중 한 번만 묻고, `LinkPreviewCard` 가 `MessageBubble` 아래에 붙는다.

**Tech Stack:** React Native 0.88 / Expo 58, NativeWind 5, React Query, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-13-chat-viewer-font-size-design.md` — "추가: 링크 미리보기" 절. 데스크톱 참조: `/Users/hwpark/Documents/rust-workspace/keyflow-talk-app/src-tauri/src/domain/chat/link_preview.rs`, `.../src/domain/chat/components/LinkPreviewCard.tsx`.

## Global Constraints

- 새 의존성 없음. 공유 `api`(ky) 를 쓰지 않는다: 토큰 · 쿠키 없이 `fetch` (`credentials: 'omit'`).
- http/https 만, 5초 제한, `text/html` 만, 앞 512KB 만 읽는다. 어떤 실패든 `null`.
- 제목 200자, 설명 300자. 제목 없으면 미리보기 없음.
- 문구: `chat.linkPreview` ko "링크 열기: {{title}} ({{site}})" / en "Open link: {{title}} ({{site}})", `chat.linkPreviewLoading` ko "미리보기 불러오는 중…" / en "Loading preview…".
- 글자는 `text-*` 클래스(앱 글자 크기 설정을 따른다), Astryx 토큰만. `shadow-*`/`translate-*`/`ring-*`/`will-change-variable` 클래스 금지(루트 글자 배율 변수를 막는다).
- 커밋 한국어, `feat/test` prefix, 끝에 Co-Authored-By/Claude-Session 줄.
- Gates: `yarn test`, `yarn lint`(오류 0, 만진 파일 새 경고 0), `npx tsc --noEmit`, `yarn prettier`(관계없는 docs html 재작성은 되돌린다).

## Review Focus

- `og:image` 가 `//cdn...` · `/img/a.png` 같은 상대 주소 → 최종 주소 기준 절대 주소 (Task 1 테스트).
- 속성 순서 · 따옴표 · 대소문자가 제각각인 meta (`<META content='T' PROPERTY='og:title'>`) (Task 1 테스트).
- 리다이렉트로 로그인 페이지에 도착해도 카드를 누르면 **원래 링크**를 연다 (Task 3 체크).
- 응답이 아주 크거나 끝나지 않음 → 512KB · 5초에서 끊고 `null` (Task 2 테스트).
- 미리보기가 늦게 와도 목록이 튀지 않음: 모든 상태가 같은 크기 (Task 3 체크).

---

### Task 1: `<head>` 읽기 (순수 함수)

**Files:**
- Create: `src/utils/linkPreview.ts`, `src/utils/linkPreview.test.ts`

**Interfaces — Produces:**
- `interface LinkPreview { url: string; title: string; description: string | null; imageUrl: string | null; siteName: string }`
- `parsePreview(html: string, finalUrl: string): LinkPreview | null` — `url` = `finalUrl`, `siteName` = `og:site_name` 없으면 `hostOf(finalUrl)`(`src/utils/links.ts`).

- [ ] **Step 1: 실패하는 테스트** (데스크톱 `link_preview.rs` 의 `#[cfg(test)]` 케이스를 옮긴다)
  ```ts
  void test('og tags win over fallbacks', () => {
    const p = parsePreview(`<head><title>Plain</title>
      <meta property="og:title" content="Q4 &amp; beyond"><meta name="twitter:title" content="Tw">
      <meta property="og:description" content=" Goals  "><meta name="description" content="fallback">
      <meta property="og:image" content="/img/a.png"><meta property="og:site_name" content="Example Docs"></head>`,
      'https://example.com/docs/q4');
    assert.deepEqual(p, { url: 'https://example.com/docs/q4', title: 'Q4 & beyond', description: 'Goals',
      imageUrl: 'https://example.com/img/a.png', siteName: 'Example Docs' });
  });
  void test('falls back to twitter, then <title> and host', () => {
    const a = parsePreview(`<title> Hello &#39;x&#39; </title><meta name="description" content="d">`, 'https://www.a.com/');
    assert.equal(a?.title, "Hello 'x'"); assert.equal(a?.description, 'd'); assert.equal(a?.siteName, 'a.com'); assert.equal(a?.imageUrl, null);
    const b = parsePreview(`<meta name="twitter:title" content="Tw"><meta name="twitter:image" content="//cdn.example.com/b.png">`, 'https://a.com/');
    assert.equal(b?.title, 'Tw'); assert.equal(b?.imageUrl, 'https://cdn.example.com/b.png');
  });
  void test('attribute order, quotes and case do not matter', () => {
    assert.equal(parsePreview("<META content='T' PROPERTY='og:title'>", 'https://a.com/')?.title, 'T');
  });
  void test('no title means no preview; body is not read', () => {
    assert.equal(parsePreview('<meta name="description" content="d">', 'https://a.com/'), null);
    assert.equal(parsePreview('<body><meta property="og:title" content="late"></body>', 'https://a.com/'), null);
  });
  void test('trims to 200/300 chars, drops non-http images', () => {
    const p = parsePreview(`<meta property="og:title" content="${'t'.repeat(250)}"><meta property="og:description" content="${'d'.repeat(400)}"><meta property="og:image" content="javascript:alert(1)">`, 'https://a.com/');
    assert.equal(p?.title.length, 200); assert.equal(p?.description?.length, 300); assert.equal(p?.imageUrl, null);
  });
  ```
- [ ] **Step 2:** `yarn test` → FAIL (모듈 없음).
- [ ] **Step 3:** `parsePreview` 구현. 데스크톱의 `decode_entities` · `clean`(공백 정리 후 자르기, 빈 값 `null`) · `attributes`(따옴표 안 `>` 무시) · 첫 값 우선 규칙을 그대로 옮긴다. 상대 이미지는 `new URL(v, finalUrl)`.
- [ ] **Step 4:** `yarn test` → PASS.
- [ ] **Step 5:** 커밋 `feat: 링크된 페이지의 head 에서 미리보기 정보를 읽음`.

### Task 2: 받아오기 + 조회 훅

**Files:**
- Create: `src/domain/chat/apis/linkPreview.ts`, `src/domain/chat/queries/linkPreview.tsx`
- Create (필요 시): `src/utils/readHead.ts` + 테스트 — 바이트 자르기 로직을 순수 함수로 뺄 때

**Interfaces:**
- Consumes: Task 1 `parsePreview`, `LinkPreview`; `isHttpUrl` (`src/utils/links.ts`).
- Produces: `getLinkPreview(url: string): Promise<LinkPreview | null>`; `useLinkPreview(url: string): { preview: LinkPreview | null; isLoading: boolean }` — queryKey `['chat', 'linkPreview', url]`, `staleTime: Infinity`, `gcTime: Infinity`, `retry: false`.

- [ ] **Step 1:** `getLinkPreview`: `isHttpUrl` 아니면 `null`. `AbortController` 5초, `fetch(url, { credentials: 'omit', redirect: 'follow', signal })`, `!res.ok` 또는 `content-type` 에 `text/html` 없으면 `null`. 본문은 앞 512KB 만 (`res.body` 스트림이 있으면 512KB 에서 `reader.cancel()`, 없으면 `res.text()` 후 자르기 — RN 의 `fetch` 스트림 지원 여부를 확인해 고르고 보고서에 적는다). `parsePreview(head, res.url || url)`. 전체를 `try/catch` 로 감싸 모든 실패는 `null`.
- [ ] **Step 2:** 512KB 자르기 · 5초 제한을 테스트할 수 있게 순수 부분이 있으면 `src/utils` 로 빼고 `node --test` 로 검증 (예: `takeHead(text: string, maxBytes: number): string` — UTF-8 바이트 기준 512*1024). 없다면 이유를 보고서에.
- [ ] **Step 3:** `useLinkPreview` 를 위 옵션으로.
- [ ] **Step 4:** Gates, 커밋 `feat: 링크 미리보기를 받아오는 API 와 조회 훅을 추가함`.

### Task 3: 카드 + 말풍선 연결

**Files:**
- Create: `src/domain/chat/components/LinkPreviewCard.tsx`
- Modify: `src/domain/chat/components/MessageBubble.tsx` (말풍선 아래), `src/shared/i18n/locales/{ko,en}.json`

**Interfaces — Consumes:** Task 2 `useLinkPreview`; `previewLink`, `hostOf`, `siteInitial` (`src/utils/links.ts`); `MessageBubble` 의 기존 `openLink(url)`.

- [ ] **Step 1:** i18n 키 추가 (Global Constraints 의 문구 그대로; ko 는 `{{title}}`/`{{site}}` 보간).
- [ ] **Step 2:** `LinkPreviewCard({ url, mine, onOpen })`: 데스크톱 카드의 모양 · 상태를 옮긴다. 폭 260(화면이 좁으면 최대 폭 제한), 이미지 칸 130, 제목 `text-sm font-semibold` 1줄, 설명 3줄(자리 고정), 사이트 이름 1줄. 상태:
  - 불러오는 중: 같은 크기, 이미지 칸에 `ActivityIndicator` + `chat.linkPreviewLoading`, 아래 회색 줄 3개.
  - 이미지 없음/실패: 이미지 칸에 `siteInitial(url)` 큰 글자.
  - 미리보기 없음: 제목 = `hostOf(url)`, 설명 = URL.
  - 테두리 `border-divider`, 배경 `bg-surface`(다크 대응), 모서리 `rounded-element`.
  - `Pressable` 전체, `accessibilityRole="link"`, 라벨 `chat.linkPreview`(title, 미리보기 있으면 siteName 없으면 url), `onPress={() => onOpen(url)}` — **원래 링크**를 연다(리다이렉트 결과 아님). 이미지는 `expo-image`(`accessibilityElementsHidden`/장식).
- [ ] **Step 3:** `MessageBubble`: 삭제되지 않은 `TEXT` 메시지에 `previewLink(message.metadata, message.contents ?? '')` 가 있으면 말풍선 바로 아래 카드. 내 메시지는 오른쪽 정렬, 남의 메시지는 말풍선과 같은 왼쪽 시작선. 실패/보내는 중 메시지 표시와 겹치지 않게 기존 구조를 따른다.
- [ ] **Step 4:** 시뮬레이터(iPhone 18 Pro / iPhone Duo, Metro 8081): 링크 메시지에서 카드 · 불러오는 중 · 이미지 없는 사이트 · 미리보기 없는 링크, 라이트/다크, ko/en, 글자 크기 120% 에서 잘림 없음, 카드 탭 시 원래 링크가 열림. 못 한 항목은 "unverified".
- [ ] **Step 5:** Gates, 커밋 `feat: 링크가 든 메시지 아래에 미리보기 카드를 보여 줌`.
