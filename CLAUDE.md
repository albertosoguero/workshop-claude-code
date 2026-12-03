# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Frontend tests (Jest 29 + jsdom; the frontend has no build step):

- `npm install` once, then `npm test`
- Single file: `npx jest src/test/javascript/render.test.js`
- Single test by name: `npx jest -t "renders the on-time rate tile as a percentage"`

No linter or formatter is configured for either half.

Seed data: `python3 tools/make_seed.py` regenerates `V2__seed.sql`, `docs/data/deliveries-last-30-days.csv` and a git-ignored answer key. The Java tests assert numbers from the seed, and the Jest fixtures in `loadApp.js` copy some of them by hand, so a regenerated seed means updating both.

`pom.xml` says its dependencies are frozen and changes require a CHG ticket (see `docs/PRE-WORK.md`).

## Architecture

**One app, two halves, one origin.** Spring Boot serves the static page from `src/main/resources/static/` and the JSON API under `/api`. The frontend uses relative `fetch` calls, so there is no CORS configuration.

**Read-only, hand-written SQL.** There are no write endpoints and no JPA. `DashboardRepository` and `VendorRepository` run plain SQL through `NamedParameterJdbcTemplate`. Each controller maps to one repository method and returns a record (`Kpis`, `CarrierOnTime`, `LateDelivery`, `TicketCategoryCount`, `Vendor`) that Jackson serializes to camelCase. The frontend reads these field names directly, so a rename on the Java side breaks `app.js`.

**Business rules live in SQL.** The conventions are documented in the class comment of `DashboardRepository`: deliveries are counted by `delivered_date` (parcels in transit are excluded), an order is on time when `delivered_date <= promised_date`, revenue excludes cancelled orders, and tickets are counted by `opened_at`. Changing a rule means changing the SQL and the expected values in `DashboardRepositoryTest`.

**Dates come from one clock.** `ClockConfig` pins "today" to `ops.today` (2026-09-21). `DateRange.resolve` applies the defaults (last 30 days ending today) and does no validation: a malformed date returns 500, and `from` after `to` returns an empty result (known issue, TODO-232). The frontend takes "today" from `/api/health` and never uses the browser clock.

**Frontend load sequence.** `app.js` calls `/api/health`, builds the default range, then loads four endpoints in parallel (`kpis`, `on-time`, `late` with `limit=20`, `tickets/by-category`) and renders them. Vendors load separately. All errors go to a single status line.

**`app.js` runs in two environments.** The file is one IIFE around `initApp(document, fetchImpl)`. In the browser it attaches to `window.OpsDashboard` on `DOMContentLoaded`; under Jest it uses `module.exports`. Keep both exports when editing it.

**Two Spring profiles, one schema.** `postgres` is the default; `demo` uses H2 in PostgreSQL mode with the same Flyway migrations in `db/migration/`. The SQL must run unchanged on both. The Java tests run on `demo`, so the PostgreSQL path is not covered by the test suite.

**Jest harness.** `loadApp.js` puts `index.html` into jsdom, replaces `fetch` with a fake backed by fixtures, and starts `app.js`. `harness.test.js` checks that every `id` in `index.html` appears in `REGISTERED_IDS`, so a new element also requires updating that list. The fake is written by hand and is not generated from the backend.

**Theme.** `style.css` hardcodes light-theme colours; the theme toggle is TODO-231.

**Database access for ad-hoc queries.** `.mcp.json` registers a read-only `postgres` MCP server for the local compose database.

**CI.** `docs/examples/ci.workflow.yml` runs both suites on every pull request. It is an example, not an active workflow; it must be copied to `.github/workflows/` to take effect.

- Las dependencias de pom.xml están congeladas. Cualquier cambio necesita un ticket CHG.