# Koifolio

A portfolio tracker for individual investors that runs fully on your own device, as a desktop app (and later on Android), with no server, no Docker and no database to run. It is the rebuild of [koifolio-legacy](../koifolio-legacy), a self-hosted version (Spring Boot, Postgres and a web UI in Docker), on [koi-core](../koi-core) (data and app plumbing) and [koi-ui](../koi-ui) (components and look), like [koiban](../koiban).

> **Status:** just started. Nothing but the empty app from the koi-core template exists yet. Plans: [docs/planning/](docs/planning/README.md).

## Run it

```
npm install
npm run dev
```

Needs Rust and `cargo-tauri` (see koi-core's README).
