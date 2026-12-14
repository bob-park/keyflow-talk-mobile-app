---
title: Dev Environment & Quality Gates
scope: package.json
applies_to: running scripts, pre-commit lint/format, verifying UI changes
related:
  - ../tech-stack.md
  - ./git.md
---

# Dev Environment & Quality Gates

> 코드 변경 완료 전: `yarn lint` 통과, `yarn prettier` diff 없음. UI 변경은 가능하면 `yarn ios`/`yarn android` 로 시뮬레이터 확인. `.env` 변경 후 `yarn start --clear` 로 Metro 재시작.

## Quality gates

Before finishing any code change:

- `yarn lint` — must pass.
- `yarn prettier` — must produce no diff (formatting clean).
- UI-affecting 변경은 가능하면 앱을 실행해(`yarn ios` / `yarn android`) 시뮬레이터에서 확인한다.

## Metro

- `.env` 변경 후에는 `yarn start --clear` 로 Metro 를 재시작한다.

## Push on the iOS simulator

- Needs a dev build (`npx expo run:ios`), not Expo Go.
- Copy `scripts/push/room.apns`, replace `<roomId>` with a real room id, then run
  `xcrun simctl push booted com.malgn.keyflow-talk <file>.apns` (or drag the file onto the simulator).
- `redirect` goes under the top-level `body` key: on iOS, expo-notifications reads a remote push's `data` from there
  (the Expo push service puts `data` there too).
- Foreground pushes are silent by design; background or kill the app to see the banner.
