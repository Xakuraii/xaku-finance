# Testing Strategy — XakuFinance 1.0.0

**Status:** Implemented and verified across the Rust backend and React/TypeScript frontend.  
**Principle:** Every feature and financial invariant is verified against real encrypted SQLCipher databases, randomized property tests, and frontend component tests — never assumed from compilation alone.

---

## 1. Test Stack & Commands

| Layer | Framework & Location | Run Command |
|---|---|---|
| **Rust Unit Tests** | Built-in `#[cfg(test)]` in `src-tauri/src/domain/{money,periods}.rs` (`4` tests) | `cargo test -j 4 --manifest-path src-tauri/Cargo.toml` |
| **Rust Encrypted Integration Suites** | `src-tauri/tests/{sqlcipher_verification,financial_core,planning_and_analytics,import_export,legacy_migration,backup_restore}.rs` (`21` tests) | Same as above |
| **Property-Based Invariants** | `proptest` (`src-tauri/tests/financial_properties.rs` — `2` randomized suites) | Same as above |
| **Frontend Component & Logic Tests** | `vitest` + `@testing-library/react` (`frontend/src/**/*.test.{ts,tsx}` — `17` files, `47` tests) | `npm --prefix frontend test` |
| **Static Type & Lint Checks** | `tsc --noEmit`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` | `.\scripts\run.ps1 test` |
| **Performance & Benchmarks** | `criterion` (`src-tauri/benches/financial_benchmarks.rs`) & release `benchmark_suite` (`src-tauri/examples/benchmark_suite.rs`) | `cargo bench --manifest-path src-tauri/Cargo.toml` |

---

## 2. Core Verification Suites

### Rust Integration & Property Suites (`27` Tests Total)
1. **`sqlcipher_verification.rs` (`1` test):** Confirms database bytes on disk are ciphertext (non-SQLite header), `PRAGMA cipher_version` is active, and `WAL` / `synchronous = FULL` / `foreign_keys = ON` are enforced.
2. **`financial_core.rs` (`6` tests):** Verifies idempotent schema migrations `v1`–`v2`, SQLite immutability triggers blocking `journal_entry`/`posting`/`txn_transaction_audit` tampering, liability opening balance signs, transaction statuses/splits/optimistic locking/audit revisions, cross-currency FX transfers, category archival ledger reassignment, and multi-currency tag analytics.
3. **`planning_and_analytics.rs` (`6` tests):** Verifies budget lifecycle & positive rollover caps, linked-account vs earmark savings capacity caps, debt disbursement/repayment/interest/amortization, Net Worth snapshot invalidation + `fx_effect_minor` + zero silent 1:1 fallback, multi-currency Safe-to-Spend/Daily Allowance/Emergency Fund, reports reconciliation, dashboard, insights, notifications, Argon2id App Lock, and `reset_local_data`.
4. **`import_export.rs` (`2` tests):** Verifies CSV/XLSX import parsing (`$` / `៛`), `max_score` duplicate detection, job ownership guards, 4-format exports (`csv`, `xlsx`, `pdf`, `json`), and formula-injection neutralization.
5. **`legacy_migration.rs` (`3` tests):** Verifies exact 0.1.0 fixture balance & count parity (`tests/fixtures/legacy_export_v1_sample.json`), tampered checksum rejection without modifying live DB, and automatic pre-migration recovery backup.
6. **`backup_restore.rs` (`3` tests):** Verifies portable passphrase-rekeyed `.zip` cross-device restore, tampered archive SHA-256 rejection without touching live DB, and automatic retention pruning preserving manual backups.
7. **`financial_properties.rs` (`2` suites):** Randomized `proptest` sequences proving every posted entry balances zero-sum per currency and `Money` parse/format roundtrips identically for `0..=4` decimal digits.

### Frontend Suites (`17` Files / `47` Tests)
- Exact minor-unit `money.test.ts` formatting/conversion
- Virtualized `transactions-table.test.tsx` (`5,000` rows rendered cleanly via `@tanstack/react-virtual`)
- `SplitEditor`, `TransferDialog`, `ColumnMappingStep`, `DashboardPage`, `BudgetCard`, `SavingsGoalCard`, `DebtCard`, `NetWorthCard`, `SafeToSpendCard`, `EmergencyFundCard`, `SpendingByTagCard`, `ReportsView`, `NotificationBell`, `SettingsPage`, `DataExportDialog`.
