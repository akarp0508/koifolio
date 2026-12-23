# CLAUDE.md

## Status

Just started: only the app template from koi-core exists (`src/App.tsx` and `src/data.ts` are its example notes app, to be replaced). Building piece by piece, guided by the plan in `docs/planning/`. Don't write code for a piece until its plan is agreed with the user. Only write into the docs what the user has agreed; open ideas stay in chat. Build one piece at a time.

## What it is

Koifolio is a portfolio tracker that runs fully locally (Tauri + React), the rebuild of the self-hosted koifolio-legacy (see `../koifolio-legacy`, archived; its `docs/` hold the domain model, decisions and roadmap, and are the source for what this app should do). It behaves much like the old one, but with no server: data lives in koi-core's synced vault, and features that need a server or a background job are rethought. Built on [koi-core](../koi-core) and [koi-ui](../koi-ui). Its second job, like koiban's, is to show what koi-core and koi-ui are still missing. See `README.md` and `docs/planning/`.

## Commands

- `npm run dev`: run the desktop app (`koi-core dev` generates the Tauri project in the git-ignored `.koi/` and starts it). Needs Rust and the system `cargo-tauri`.
- `npm run typecheck`, `npm run build`.

koi-core and koi-ui are installed from git (see `package.json`). While changing them together with the app, install from the local folders (`npm install --install-links "koi-ui@file:../koi-ui"`, and the same for koi-core) and switch back to the git install before committing `package.json` and the lockfile. After a koi-ui change, also delete `node_modules/.vite` and restart the dev app.

## Conventions

- Commit style: `<Area>: <short description>` (e.g. `Docs: add README`).
- Use koi-ui for all UI (components and tokens) and keep custom markup/CSS to a minimum, so every app looks the same. If koi-ui lacks something, suggest adding it there instead of building it here.
- UI and look-and-feel: agree on a mockup or description before implementing.
- Never put personal info (names, machines, home paths) or portfolio data in committed files.
