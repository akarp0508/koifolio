# Plan

Only what the user has agreed. Built up step by step.

## Agreed

- **What it is:** a fully local portfolio tracker (desktop first, Android later) on Tauri + React, koi-core and koi-ui. It should pretty much behave the same as the old self-hosted koifolio (now `koifolio-legacy`, archived), but with no server: no Docker, no Postgres, no login.
- **The old app is the reference.** Its features and decisions are in `../koifolio-legacy` (`README.md`, `docs/`): accounts, transactions, positions (average or FIFO cost, plans), instruments with Markdown notes, price and position history, dashboard, rules, Polish bonds, tax estimate, FX, and the planned export and review features. Its pure calculation code (`server/.../domain`) is the most reusable part, to be ported to TypeScript.

## Open

Nothing below is decided. Plan these with the user, one topic at a time:

- **Which features go in version 1** of the new app, and which of the old ones are dropped or changed.
- **Features that need the network or a background job:** prices (the old server fetched them every 15 minutes), NBP exchange rates and daily history. A local app only runs while it is open, so when and how these update is open, and so is where the data comes from.
- **Server-shaped features:** multi-user login, the MCP server for agents with its review step, the Docker stack, Git backup. Drop, replace or keep in another form (e.g. the plain-text export may become the main storage).
- **Data model in the vault:** which collections, and how the old model (accounts, transactions, instruments, notes, snapshots) maps onto koi-core's per-device records.
- **Importing the data** from the old app.
- **Platforms and order of pieces.**
