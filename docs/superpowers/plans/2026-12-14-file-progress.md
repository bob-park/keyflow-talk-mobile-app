# 파일 올리기 · 받기 진행 표시 (데스크톱과 같게) — 설계 + 계획

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]`.

**의도:** 업로드 · 다운로드 진행 막대가 카드 맨 아래 2px 줄이라 잘 안 보인다. 데스크톱 앱(`/Users/hwpark/Documents/rust-workspace/keyflow-talk-app/src/domain/chat/components/FileRow.tsx`)과 같은 모양으로 바꾸고, 막대는 파일 아이콘 오른쪽 글 칸 안에 둔다. 사용자가 시안 **B**(이름 → 상태 글 → 막대)를 골랐다.

**접근:** 한 가지. 받기 진행률 · 취소는 이미 쓰는 `expo-file-system` 의 `File.downloadFileAsync(url, dest, { onProgress, signal })` 로 된다(새 의존성 없음). 진행 계산 · 글자 맞춤은 이미 있는 `downloadPercent` · `uploadPercent` · `formatProgress` · `padPercent` (`src/utils/attachments.ts`) 를 쓴다.

## 설계 (사용자 승인)

- 카드: 높이 52, 폭 260(최대 100%), `rounded-element`, `border-divider` · `bg-surface`. 왼쪽 배지 32(`rounded-inner`, 기존 `BADGE_BG/BADGE_TEXT`), 가운데 글 칸(flex-1, min-w-0), 오른쪽 버튼 28(`rounded-inner`, `bg-accent-muted`, 아이콘 14).
- 글 칸: ① 이름 `text-xs font-semibold` 1줄 ② 상태 `text-xs tabular-nums`: 올리는 중 "올리는 중 45% · 1.2 MB / 3.0 MB", 받는 중 "받는 중 72% · 18 MB / 25 MB", 완료 = 용량. 진행 중 문구는 데스크톱처럼 숫자가 우선 — 좁으면 "올리는 중"/"받는 중" 이 먼저 빠진다. 숫자를 모르면 "올리는 중…"/"받는 중" ③ 진행 중에만 막대: 글 칸 폭, 높이 3, 둥근 끝, 트랙 `bg-accent/20`, 채움 `bg-accent`(다크 짝). 값 모르면 왕복 막대(동작 줄이기면 멈춘 40% 막대).
- 버튼: 완료 = 받기(`download`), 받는 중 = 취소(`close`) → 다운로드 중단, 실패 안내 없음, 올리는 중 = 없음. 받기가 끝나면 지금처럼 공유 시트.
- 카드 전체 탭 = 받기 (모바일 기존 동작 유지, **작성자 판단**). 길게 누르기 → 메시지 메뉴 유지.
- 접근성: 막대 `accessibilityRole="progressbar"` + 라벨(파일 이름) + 값(있을 때만). 버튼 라벨 "{{name}} 받기" / "{{name}} 받기 취소" (en "Download {{name}}" / "Cancel downloading {{name}}"). 버튼 터치 영역 ≥44(hitSlop).
- 문구(ko/en, 데스크톱 `src/shared/i18n/{ko,en}.ts` 에서 옮김): `chat.uploadingShort`, `chat.downloading`, `chat.progressAmounts`("{{percent}}% · {{done}} / {{total}}"), `chat.download`, `chat.cancelDownload`, `chat.downloadingFile`. 기존 키는 재사용.
- 제약: Astryx 토큰만, `shadow-*`/`translate-*`/`ring-*`/`will-change-variable` 금지, 글자는 `text-*`(앱 글자 크기 따름). 52 높이가 120% · 큰 시스템 글자에서 잘리면 `min-h` 로 자라게(잘림은 실패).

## Task 1: 받기 진행률 · 취소 (훅)

**Files:** Modify `src/domain/chat/queries/attachments.tsx` (`useShareAttachment`).
**Produces:** `useShareAttachment(roomId)` → `{ share(a: Attachment): void; cancel(id: string): void; downloads: Record<string, DownloadState> }` (`DownloadState` = `src/utils/attachments.ts` 의 `{ received, total }`, total 모르면 null). 기존 `sharingId` 를 쓰던 곳(`AttachmentView.tsx`, `viewer.tsx`)도 맞춘다(뷰어 공유 버튼은 `downloads[item.id]` 존재 여부로 busy).
- [ ] `File.downloadFileAsync(url, file, { idempotent: true, onProgress, signal })`; `onProgress` 는 `{ bytesWritten, totalBytes(-1 → null) }` 를 상태로(초당 너무 잦으면 rAF/100ms 로 묶기 — 판단). 취소는 `AbortController.abort()`; AbortError 는 조용히, 나머지 오류는 기존 `chat.downloadFailed` 알림. 끝나면 상태 제거.
- [ ] Gates 후 커밋 `feat: 첨부 파일 받기 진행률을 알고 취소할 수 있게 함`.

## Task 2: FileRow 새 모양 (B안)

**Files:** Modify `src/domain/chat/components/FileRow.tsx`, `AttachmentView.tsx`, `src/shared/i18n/locales/{ko,en}.json`; (필요 시) 상태 문구 조립을 순수 함수로 `src/utils/attachments.ts` + 테스트.
**Consumes:** Task 1 `downloads`, `cancel`.
- [ ] 위 설계대로. 순수 로직(상태 문구 고르기)이 생기면 `node --test` 테스트.
- [ ] 시뮬레이터(iPhone 18 Pro, Metro 8081 사용자 것 — 끄지 말 것): 완료 · 받는 중(큰 파일) · 취소 · 올리는 중, 라이트/다크, ko/en, 앱 120%. 메시지는 "KeyFlow Talk 테스트" 방에만. 못 한 건 unverified.
- [ ] Gates(`yarn test`, `yarn lint` 오류 0, `tsc`, `yarn prettier` — 관계없는 docs html 재작성은 되돌림) 후 커밋 `feat: 파일 올리기 · 받기 진행을 아이콘 옆 막대와 숫자로 보여 줌`.
