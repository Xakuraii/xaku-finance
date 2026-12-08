# Changelog — XakuFinance

All notable releases and verified engineering changes for XakuFinance are recorded here.

---

## Unreleased

- Added first-account setup from the dashboard and keyboard-accessible workspace navigation.
- Added retry controls on planning pages and a clear desktop download path for browser visitors.
- Dashboard totals use recorded exchange rates, and budget totals can be viewed by currency.
- Exchange-rate edits keep the previous display rate if saving fails.
- Transaction exports respect the register filters, and account and transaction amounts preserve negative signs and custom currency precision.

## [1.0.0] — 2026-12-07

### Added — Local-First Desktop Architecture
- **Tauri 2 + Rust Backend (`src-tauri/`):** Replaced Django 5.2, DRF, PostgreSQL 16, Celery/Redis, Docker Compose, and online identity flows with a compiled Rust modular monolith exposing 112 typed Tauri IPC commands.
- **Embedded SQLCipher 4 Database (`0001_initial_schema.sql`, `0002_performance_indexes.sql`):** AES-256 encrypted local storage at `%LOCALAPPDATA%\XakuFinance\data\finance.db` with 32-byte key stored in Windows Credential Manager (`keyring`), `WAL` mode, `synchronous = FULL`, `foreign_keys = ON`, `128 MB` cache, persistent `query_only` reader handle, and SQLite immutability triggers.
- **Complete Double-Entry Financial Suite & 21 Repaired Defects (`docs/FEATURE_PARITY.md`):** Exact `i64` minor units + `rust_decimal` (`ROUND_HALF_UP`) across ledger, accounts, liability opening balances, keyset-paginated virtualized transactions (`@tanstack/react-virtual`), splits, tags, same/cross-currency FX transfers, budgets with positive rollover, savings goals (`linked_account` & `earmark` caps), liabilities & amortization, Net Worth (`ledger_seq` + `rate_set_hash`), Safe-to-Spend, Daily Allowance, Emergency Fund, 8 reconciled reports, offline deterministic Insights, streaming CSV/XLSX imports, and CSV/XLSX/PDF/JSON exports (with formula-injection protection).
- **Legacy 0.1.0 Staging Migration (`xakufinance-legacy-export-v1`):** Imports 0.1.0 JSON bundles in an encrypted staging SQLCipher database, repairs legacy unlinked debt journal links (`backfill_legacy_debt_journal_links`), validates `quick_check`, foreign keys, ledger drift, counts, and balances, saves automatic recovery snapshots, and swaps atomically (`replace_database_atomically`).
- **Portable Encrypted `.zip` Backup & Atomic Restore (`xakufinance-backup-v1`):** Online SQLCipher backup with SHA-256 manifest, optional Argon2id passphrase re-keying for cross-machine recovery, automatic scheduled backups with manual-backup-safe retention pruning, and UI workflows in Settings & Welcome screens.
- **Security, Packaging & Developer Tooling:** Optional Argon2id App Lock, self-hosted `@fontsource/*` fonts, externalized `/theme-init.js` for strict `script-src 'self'` CSP, convenience launchers under `scripts/`, GitHub Actions CI & Windows release workflows (`.github/workflows/`), and compiled NSIS `.exe` / `.msi` installers.

### Removed
- Removed deprecated `0.1.0` `backend/` Django/Python codebase, `docker-compose.yml`, `.dockerignore`, `.env.example`, `Makefile`, `benchmarks/`, and obsolete 0.1.0 planning/OpenAPI artifacts.

---

## [0.1.0] — 2026-11-19 (Historical Web Prototype)

- Initial full-stack Django 5.2 + PostgreSQL 16 + React 19 SPA implementation establishing the double-entry ledger, accounts, transactions, transfers, budgets, savings goals, debts, financial intelligence calculators, and design system prior to the 1.0.0 desktop re-architecture.
