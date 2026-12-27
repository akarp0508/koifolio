# CLAUDE.md

## What it is

Koifolio is a portfolio tracker that runs fully locally (Tauri + React), the rebuild of the self-hosted [koifolio-legacy](https://github.com/akarp0508/koifolio-legacy) (archived; its `docs/` hold the original domain model and decisions). It behaves much like the old one, but with no server: data lives in koi-core's synced vault, and features that need a server or a background job are rethought. Built on [koi-core](https://github.com/akarp0508/koi-core) and [koi-ui](https://github.com/akarp0508/koi-ui). Its second job is to show what koi-core and koi-ui are still missing. See `README.md`.

Work goes by GitHub issues, one branch and PR each; what is still to do lives in the issues.

## Commands

- `npm run dev`: run the desktop app (`koi-core dev` generates the Tauri project in the git-ignored `.koi/` and starts it). Needs Rust and the system `cargo-tauri`.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. The GitHub check runs the first three on every PR.
- Android: `npm run android:init` once, then `npm run android:dev` (a phone on USB) or `npm run android:build -- --apk --debug --target aarch64`. Needs the Android SDK and NDK (`ANDROID_HOME`, `NDK_HOME`).

koi-core and koi-ui are installed from git (see `package.json`). While changing them together with the app, install from a branch (`npm install "koi-ui@github:akarp0508/koi-ui#<branch>"`) or the local folder (`npm install --install-links "koi-ui@file:../koi-ui"`), and switch back to the plain git install before merging. After a koi-ui change, also delete `node_modules/.vite` and restart the dev app.

## Conventions

- Commit style: `<Area>: <short description>` (e.g. `Docs: add README`).
- Use koi-ui for all UI (components and tokens) and keep custom markup/CSS to a minimum, so every app looks the same. If koi-ui lacks something, suggest adding it there instead of building it here.
- UI and look-and-feel: agree on a mockup or description before implementing.
- Every text on screen goes through `t` (`src/i18n.ts`), with its Polish in `src/pl.ts`.
- Never put personal info (names, machines, home paths) or portfolio data in committed files; tests use made-up data.
