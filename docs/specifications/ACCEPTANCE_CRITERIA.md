# XakuFinance 1.0.0 Release Acceptance Criteria

Every item below reflects verified runtime behavior and test/build evidence on **`refactor/desktop-v1` (`1.0.0`)**.

---

## 1. Architecture, Security & Local Ownership

- [x] **Zero Server / Zero Python Runtime:** `backend/`, Docker, PostgreSQL, Redis, and Celery completely removed; entire app runs in Tauri 2 + Rust (`src-tauri/src/`).
- [x] **SQLCipher Encryption at Rest:** `DatabaseManager` verifies `PRAGMA cipher_version` non-empty, retrieves 32-byte hex key from Windows Credential Manager (`KeyStore`), and passes [`sqlcipher_verification.rs`](../../src-tauri/tests/sqlcipher_verification.rs).
- [x] **Zero-Auth Desktop Launch & Optional App Lock:** Immediate local workspace launch + optional disabled-by-default Argon2id lock (`security/applock.rs`) verified in [`planning_and_analytics.rs`](../../src-tauri/tests/planning_and_analytics.rs).
- [x] **Strict Offline CSP & Self-Hosted Assets:** Fonts bundled via `@fontsource/*`; `/theme-init.js` externalized so `script-src 'self'` applies with zero inline JS or CDN requests (`tauri.conf.json`).
- [x] **Export Formula Sanitization:** CSV and `.xlsx` cells prefixed cleanly against `=`, `+`, `-`, `@`, `\t`, `\r` (`import_export.rs`).

## 2. Double-Entry Ledger & Financial Correctness

- [x] **Exact Minor-Unit Arithmetic:** `i64` minor units + `rust_decimal` (`ROUND_HALF_UP`), zero floats in financial state (`money.rs`, `financial_properties.rs`).
- [x] **Immutability & Reconciliation:** SQLite triggers prevent posted `journal_entry`, `posting`, and `txn_transaction_audit` mutation; `proptest` confirms zero-sum per currency across randomized operation sequences (`financial_core.rs`, `financial_properties.rs`).
- [x] **Multi-Currency Integrity (No Silent 1:1 Fallback):** Accounts, transfers, tag analytics, Net Worth, Safe-to-Spend, Daily Allowance, Emergency Fund, and all 8 reports never mix currencies raw or silently fall back 1:1 (`planning_and_analytics.rs`).
- [x] **All 21 Audited 0.1.0 Defects Resolved:** Documented and traced in [`docs/FEATURE_PARITY.md`](../FEATURE_PARITY.md).

## 3. Data Continuity, Performance & Windows Packaging

- [x] **Legacy 0.1.0 Migration Parity:** `xakufinance-legacy-export-v1` staging importer passes exact count/balance parity, defect #10 debt JE backfill, tamper rejection, and recovery backup (`legacy_migration.rs`).
- [x] **Portable Encrypted `.zip` Backup & Atomic Restore:** `xakufinance-backup-v1` cross-device Argon2id re-key roundtrip, SHA-256 tamper rejection, and automatic retention pruning pass (`backup_restore.rs`).
- [x] **Performance Verified (`1k`–`1M` Transactions):** Cold startup `39.744 ms`, `10k` `list_accounts` `0.656 ms`, keyset transaction filter `< 0.85 ms` across `1k`–`100k`, 1,000-row CSV import `548.80 ms` ([`docs/PERFORMANCE.md`](../PERFORMANCE.md)).
- [x] **Release Build & Installers:** `npm run build` produces `xakufinance.exe` (`28.89 MB`), `XakuFinance_1.0.0_x64-setup.exe` (`9.86 MiB`), and `XakuFinance_1.0.0_x64_en-US.msi` (`12.76 MiB`).
