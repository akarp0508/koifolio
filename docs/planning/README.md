# Plan

Only what the user has agreed. Built up step by step.

## Agreed

- **What it is:** a fully local portfolio tracker (desktop first, Android later) on Tauri + React, koi-core and koi-ui. It should pretty much behave the same as the old self-hosted koifolio (now `koifolio-legacy`, archived), but with no server: no Docker, no Postgres, no login.
- **The old app is the reference.** Its features and decisions are in `../koifolio-legacy` (`README.md`, `docs/`): accounts, transactions, positions (average or FIFO cost, plans), instruments with Markdown notes, price and position history, dashboard, rules, Polish bonds, tax estimate, FX, and the planned export and review features. Its pure calculation code (`server/.../domain`) is the most reusable part, to be ported to TypeScript.
- **Version 1 contains:** accounts (one currency each), transactions (buy, sell, dividend, deposit, withdrawal), instruments with Markdown notes (plus sector and risk), positions (average and FIFO cost, realized gains, weights), automatic prices, and a portfolio page. No manual prices in v1.
- **Later batches (not v1):** history charts, splits, purchase-date FX, plans per account, rules, tax estimate, importing the old app's data, Polish bonds.
- **AI access comes through koi-core's AI layer** (being built in parallel), not a koifolio-owned MCP server. koifolio supplies the tools (portfolio calculations and data changes) once that layer is ready.
- **Price source:** bankier, behind a small provider interface so another source can be added later. Markets at the start: Polish (GPW, NewConnect, ETFs) and US (NYSE, NASDAQ), both covered by bankier.
- **Price updates:** on start-up, then every ~15 minutes while the app is open, plus a Refresh button.
- **Price storage:** one price record per ticker in koi-core's shared vault area, so any device that fetches updates it and the others see it after sync (newest fetch wins). Each record keeps price, currency, fetch time and source.
- **Fetch failure:** keep the last price, show how old it is (with a stale marker past a threshold), never block the app.
- **History is stored as daily open, high, low and close** (not just the close), so candle charts can be added later without changing the data (candle charts themselves are not in scope for now). Only finished days are stored.

## Proposed (not agreed)

- Keep the calculations as plain functions with no screen code, so the UI and the AI tools call the same code.

## Open

Nothing below is decided. Plan these with the user, one topic at a time:

- **Automatic prices (mostly agreed):** the stale threshold, network permissions on desktop and Android, and whether NBP rates and daily history join this batch or the next. The old server fetched prices every 15 minutes; a local app only runs while it is open. Same question for NBP exchange rates and daily history.
- **Server-shaped features:** multi-user login, the review step for agent changes (the MCP server itself is replaced by koi-core's AI layer), the Docker stack, Git backup. Drop, replace or keep in another form (e.g. the plain-text export may become the main storage).
- **Data model in the vault:** which collections, and how the old model (accounts, transactions, instruments, notes, snapshots) maps onto koi-core's per-device records.
- **Importing the data** from the old app.
- **Platforms and order of pieces.**
