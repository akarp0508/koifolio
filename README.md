# Koifolio

A portfolio tracker for individual investors that runs entirely on your own devices: a desktop app (Linux, Windows, macOS) and an Android app, with no server, no account and no database to run. Your data is plain files in a folder you choose, kept in step between devices by any sync tool (Syncthing, a cloud folder, ...).

It is built on [koi-core](https://github.com/akarp0508/koi-core) (data, sync and app plumbing) and [koi-ui](https://github.com/akarp0508/koi-ui) (components and look), and is the local rebuild of the self-hosted [koifolio-legacy](https://github.com/akarp0508/koifolio-legacy).

## What it does

- **Accounts and transactions:** buys, sells, dividends (with tax withheld), deposits, withdrawals, fees, opening balances and splits, one currency per account. Cash and positions are always calculated from the transactions, never stored.
- **Positions:** average or FIFO cost per account, realized and unrealized gain, weights, oversold warnings.
- **Prices:** fetched automatically (Polish and US markets, from bankier), with how old each price is; a price can also be set by hand. Daily history is kept for charts.
- **Currencies:** NBP exchange rates; totals in a base currency, and each purchase converted at the rate of its day, so currency gains show separately.
- **Dashboard:** value over time against what you paid in, 1D to 1Y changes, breakdowns by sector and risk, filters by account and tag, and a list of what needs attention.
- **Company pages:** price candles with your average buy price, your holding's value against its cost, a plan per account (target, stop, risk), a Markdown note, your events and the trades. Price history goes back five years, longer on demand.
- **Events:** your own dated events (earnings, ex-dividend dates, reminders) with an importance level, in a tab and on the company page.
- **Rules:** e.g. no company above a share of the portfolio, or at least a share in low risk.
- **Polish retail bonds** (TOS, ROS, EDO, ROD, COI, ROR, DOR, OTS), valued from their terms.
- **Tax estimate** for a year: sales and dividends, by tax rate.
- **AI tools (desktop):** through koi-core, AI agents can read the portfolio and propose changes, each one approved by you.
- English and Polish.

It is a personal tool and an estimate, not financial or tax advice.

## Download

Get the latest build for your system (Linux, Windows, macOS, Android) from the [Releases page](https://github.com/akarp0508/koifolio/releases). The desktop builds are not code-signed, so Windows and macOS warn on the first start. On Android, install the APK; updates must come from the same release key.

## Where the data lives

On first start you pick a folder (the vault). Koifolio keeps its data in its own `koifolio/` folder inside it: each device writes only its own file per collection, and koi-core merges them field by field, so a sync tool never sees two devices writing the same file. See koi-core's README for the details.

## Run it

Needs Node.js, Rust and the Tauri CLI (`cargo-tauri`); see koi-core's README.

```sh
npm install
npm run dev          # the desktop app
npm test             # the tests (Vitest)
npm run typecheck
npm run lint
```

Android needs the Android SDK and NDK (`ANDROID_HOME`, `NDK_HOME`):

```sh
npm run android:init                                        # once
npm run android:dev                                         # on a phone connected over USB
npm run android:build -- --apk --debug --target aarch64     # a standalone APK
```

## Releases

Pushing a tag like `v0.2.0` runs the Release workflow: it builds Linux (AppImage, .deb, .rpm), Windows (.msi, .exe), macOS (.dmg) and Android (.apk) and puts them in a draft GitHub release, to check and publish by hand. Run by hand from the Actions tab, it only builds and keeps the files on the run. The version comes from `package.json`.

The Android APK is signed with the app's release key from the repository secrets: `KOI_ANDROID_KEYSTORE_BASE64` (the keystore, base64), `KOI_ANDROID_KEYSTORE_PASSWORD`, `KOI_ANDROID_KEY_ALIAS` and `KOI_ANDROID_KEY_PASSWORD`. Every update must be signed with the same key. The desktop builds are not code-signed, so Windows and macOS warn before the first start.

## License

[MIT](LICENSE)
