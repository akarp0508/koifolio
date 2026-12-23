# Plan

Only what the user has agreed. Built up step by step.

## Agreed

- **What it is:** a fully local portfolio tracker (desktop first, Android later) on Tauri + React, koi-core and koi-ui. It should pretty much behave the same as the old self-hosted koifolio (now `koifolio-legacy`, archived), but with no server: no Docker, no Postgres, no login.
- **The old app is the reference.** Its features and decisions are in `../koifolio-legacy` (`README.md`, `docs/`): accounts, transactions, positions (average or FIFO cost, plans), instruments with Markdown notes, price and position history, dashboard, rules, Polish bonds, tax estimate, FX, and the planned export and review features. Its pure calculation code (`server/.../domain`) is the most reusable part, to be ported to TypeScript.
- **Version 1 contains:** accounts (one currency each), transactions (buy, sell, dividend, deposit, withdrawal), instruments with Markdown notes (plus sector and risk), positions (average and FIFO cost, realized gains, weights), automatic prices, and a portfolio page. No manual prices in v1.
- **Later batches (not v1):** history charts, splits, purchase-date FX, plans per account, rules, tax estimate, Polish bonds.
- **AI access comes through koi-core's AI layer** (being built in parallel), not a koifolio-owned MCP server. koifolio supplies the tools (portfolio calculations and data changes) once that layer is ready.
- **Price source:** bankier, behind a small provider interface so another source can be added later. Markets at the start: Polish (GPW, NewConnect, ETFs) and US (NYSE, NASDAQ), both covered by bankier.
- **Price updates:** on start-up, then every ~15 minutes while the app is open, plus a Refresh button.
- **Price storage:** one price record per ticker in a `prices` collection in koifolio's own vault folder (not koi-core's cross-app shared area), so any device that fetches updates it and the others see it after sync (newest fetch wins). Each record keeps price, currency, fetch time and source.
- **Fetch failure:** keep the last price, show how old it is (with a stale marker past a threshold), never block the app.
- **History is stored as daily open, high, low and close** (not just the close), so candle charts can be added later without changing the data (candle charts themselves are not in scope for now). Only finished days are stored.
- **Stale marker after 1 hour** without a successful fetch.
- **This prices batch fetches only the latest price.** NBP exchange rates and daily history come in the next batch.
- **Transactions point to their instrument by id**, not by ticker text, so renaming or fixing a ticker changes one record.
- **An account's cash balance is calculated from its transactions,** never stored, so two devices can't overwrite each other's change. History that began before tracking is covered by an opening-balance entry.
- **All transactions are one collection with a type field** (buy, sell, dividend, deposit, withdrawal, fee, opening balance), each type keeping only the fields it needs.
- **Buy and sell store quantity, unit price and fee;** the total is calculated. A buy fee raises cost, a sell fee lowers proceeds.
- **Cost method (average or FIFO) is a setting per account in v1.** It only matters when selling. Choosing it per sale is an idea for later, not agreed.
- **Dividends store gross and tax withheld;** the form also accepts net only (withheld = 0). Returns count the net amount.
- **Overselling is saved with a warning** (marked oversold), so history can be entered in any order.
- **Deleting a transaction uses koi-core's delete marker;** deleted ones stay out of the numbers.
- **An instrument record holds:** ticker, name, sector (free text, suggested from the ones you already use), risk (low, medium, high) and the currency found by the price fetcher.
- **Instrument notes are a koi-core Markdown document per instrument** (a `.md` file with front matter).
- **An account record holds:** name, currency (one per account), cost method (average or FIFO) and an optional tax rate (unused until the tax batch).
- **Instrument notes are in v1** (koi-core documents now exist), built with the instruments piece.
- **v1 collections:** `accounts`, `instruments`, `transactions`, `prices` (records) and `settings` (a single: base currency, language). Notes are a `notes` documents collection.
- **Daily history uses a koi-core series** (`history`, key = date, open/high/low/close, one per instrument) in the later history batch; the latest price stays a record in `prices`.
- **AI tools are the last piece of v1:** generated read tools plus own tools for portfolio calculations, through koi-core's `tools`.
- **Build order for v1:** accounts, transactions, instruments (with notes), positions, prices, portfolio page, AI tools. Each piece is a GitHub issue, built on its own branch with a PR that closes it. One piece at a time, each tested by the user before the next.
- **Desktop only for v1;** Android is checked after v1.
- **No import from the old app:** koifolio starts fresh.

## Agreed: the rest of the old features

v1 is built. The remaining features of the old app come in this order, one GitHub issue and PR each:

1. Daily history and a position history chart (a koi-core series)
2. FX: NBP rates, totals in the base currency
3. Portfolio dashboard: value over time, 1D to 1Y changes, sector and risk breakdowns, attention list, filters (account, tags)
4. Splits
5. Purchase-date FX (cost and currency gain)
6. Plans per account (target, stop, risk)
7. Rules (maximum per company, minimum in low risk)
8. Tax estimate and dividend income
9. Polish bonds (TOS, ROS, EDO, ROD)
10. Company page (account tabs, chart, notes, plans, trades)
11. Polish interface
12. Manual prices and more bonds (COI, ROR, DOR, OTS)

Later, not scheduled: risk and scenarios view, rule explanations, broker import, earnings calendar.

**Dropped** because they don't fit a local koi-core app: login, users and passkeys; the MCP server and tokens (koi-core's AI layer replaces them); the review page (koi-core asks approval per change and has Undo); export, restore and Git backup (the data is already plain files in the vault); Docker, Postgres and deployment.

## Proposed (not agreed)

- Keep the calculations as plain functions with no screen code, so the UI and the AI tools call the same code.

## Open

Nothing below is decided. Plan these with the user, one topic at a time:

- **Automatic prices:** network permissions on desktop and Android (checked when building).
- **Server-shaped features:** multi-user login, the review step for agent changes (the MCP server itself is replaced by koi-core's AI layer), the Docker stack, Git backup. Drop, replace or keep in another form (e.g. the plain-text export may become the main storage).
- **Data model details:** exact fields and schemas per collection, to be settled when each piece is built.
