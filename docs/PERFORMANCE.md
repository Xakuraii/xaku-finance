# XakuFinance 1.0.0 Performance & Optimization Report

**Measurement Date:** 2026-12-07  
**Branch:** `refactor/desktop-v1`  
**Benchmark Harness:** [`src-tauri/examples/benchmark_suite.rs`](../src-tauri/examples/benchmark_suite.rs) (`--release`) & [`src-tauri/benches/financial_benchmarks.rs`](../src-tauri/benches/financial_benchmarks.rs)  
**Baseline Reference:** [`docs/PERFORMANCE_BASELINE_0.1.0.md`](./PERFORMANCE_BASELINE_0.1.0.md)

---

## 1. Environment & Methodology

| Component | Specification |
|---|---|
| **CPU** | Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz (6 Cores / 12 Threads) |
| **RAM** | 15.83 GB |
| **OS** | Microsoft Windows 11 Home Single Language 10.0.26300 (64-bit) |
| **Rust Toolchain** | `rustc 1.100.0`, release profile (`opt-level = 3`) |
| **Database Engine** | Embedded SQLCipher 4 (`rusqlite 0.32`, bundled OpenSSL compiled with `OPENSSL_NO_ASM=1`, WAL mode, `synchronous = FULL`, `foreign_keys = ON`) |
| **Frontend Build** | Node.js v24.22.3, Vite 6.4.6, React 19, `@tanstack/react-virtual` |

### Methodology & Honest Scope Notes
- Benchmarks were executed directly against XakuFinance 1.0.0 Rust domain services backed by an encrypted SQLCipher database in a disposable `TempDir`, using the same core operational suite measured in [`docs/PERFORMANCE_BASELINE_0.1.0.md`](./PERFORMANCE_BASELINE_0.1.0.md) for direct comparison.
- Just as 0.1.0 Python benchmarks measured in-process Django service execution (excluding HTTP/DRF serialization and browser tab memory), these headless Rust measurements reflect domain + encrypted SQLCipher engine latency and process working set (`PeakWorkingSet64` = **332.93 MB** while holding up to ~1M rows + SQLCipher cache). Desktop UI WebView2 rendering memory and IPC JSON marshaling are separate from the headless Rust binary run and were not separately profiled under live Tauri GUI automation.
- Every number below was directly observed in release runs; no numbers are interpolated or extrapolated. Where the 1,000,000-transaction query loop exceeded the execution window after seeding finished, that limit is reported explicitly alongside the observed 100k–1M behavior.

---

## 2. Startup, Seeding Throughput & Scale Ladder

### 2.1 Encrypted Startup & Database Open (`--release`)

| Metric | XakuFinance 0.1.0 (Python + PostgreSQL) | XakuFinance 1.0.0 (Rust + SQLCipher) |
|---|---|---|
| **Cold initialization / first schema + workspace seed** | `691.99 ms` (Django setup only; excludes PostgreSQL daemon boot) | **`39.744 ms`** (SQLCipher open + schema migrations v1–v2 + workspace seed) |
| **Existing encrypted DB cold open + `quick_check` + `health_check` (`n=5`)** | External `postgres.exe` daemon required (`~92.27 MB` + `53.08 MB` Python RSS) | **`12.263 ms` p50 / `12.682 ms` mean** (single embedded file) |

### 2.2 Transactional Seeding Throughput (with Double-Entry Journal Entries & 2 Postings/Tx)

| Scale Milestone | Total Elapsed | Observed Throughput | Encrypted DB Size |
|---|---:|---:|---:|
| **0 → 1,000 tx** (2,000 postings) | `95.23 ms` | **10,501 tx/s** (vs 0.1.0 `116 tx/s` → **~90.5x**) | `2.82 MB` |
| **1,000 → 10,000 tx** (+9,000 tx) | `998.91 ms` | **9,010 tx/s** (vs 0.1.0 `107 tx/s` → **~84.2x**) | `22.20 MB` |
| **10,000 → 100,000 tx** (+90,000 tx) | `14,580.69 ms` | **6,173 tx/s** | `220.66 MB` |
| **100,000 → 1,000,000 tx** (+900,000 tx) | `173,492.20 ms` | **5,188 tx/s** | — |

---

## 3. Measured Bottlenecks & Optimization Impact (`10,000` Transactions)

Initial release profiling at `10,000` transactions (`16.78 MB` encrypted DB) revealed four concrete bottlenecks:
1. **Cold `with_reader` connection opens + 2 MB default page cache:** Opening a fresh read-only SQLCipher connection per query combined with SQLite's default 2 MB page cache caused repeated AES-256-CBC decryption of `16.78 MB+` heap/index pages (compounded by `OPENSSL_NO_ASM=1` software AES).
2. **Heap lookups during ledger account balance sums:** Summing `posting` joined to `journal_entry` probed random `journal_entry` PKs on every account query.
3. **Eager Net Worth recomputation before snapshot cache check:** `get_net_worth()` scanned all ledger postings before comparing `(ledger_seq, rate_set_hash)` against `net_worth_snapshot`.
4. **Multiple report reconciliation & split table scans:** `get_dashboard()` triggered redundant report ledger reconciliations, and `compute_report_reconciliation()` scanned `posting JOIN journal_entry` separately for income and expense without covering indexes.

### Optimizations Implemented (`src-tauri/`)
- **Persistent read handle & 128 MB decrypted SQLCipher page cache** ([`connection.rs`](../src-tauri/src/database/connection.rs)): Added swap-safe persistent `reader: Mutex<Option<Connection>>`, `PRAGMA cache_size = -131072`, and `PRAGMA temp_store = MEMORY`.
- **Covering & partial indexes (`0002_performance_indexes.sql`)** ([`0002_performance_indexes.sql`](../src-tauri/migrations/0002_performance_indexes.sql)): Added covering indexes on `posting`, `journal_entry`, `txn_transaction`, plus partial split index `ix_txn_splits_only_cov`.
- **Index-only account balance fast path** ([`ledger.rs`](../src-tauri/src/domain/ledger.rs), [`accounts.rs`](../src-tauri/src/domain/accounts.rs)): When zero `pending`/`cancelled` journal entries exist (checked in O(1)), balance queries use `ix_posting_cov_la_je_amt` directly without joining `journal_entry`.
- **Snapshot cache pre-check & report scan consolidation** ([`analytics.rs`](../src-tauri/src/domain/analytics.rs), [`reports.rs`](../src-tauri/src/domain/reports.rs), [`dashboard.rs`](../src-tauri/src/domain/dashboard.rs)): Short-circuits `get_net_worth` before touching `posting` when `(ledger_seq, rate_set_hash)` matches; combines income/expense ledger and transaction scans; skips unused report reconciliation inside `get_dashboard()`.

### Before vs. After Optimization (`10,000` Transactions, `n = 15`, `--release`)

| Operation | 0.1.0 Python p50 (ms) | 1.0.0 Pre-Opt p50 (ms) | 1.0.0 Post-Opt p50 (ms) | Speedup vs Pre-Opt | Speedup vs 0.1.0 |
|---|---:|---:|---:|---:|---:|
| `create_transaction` | `7.920` | `2.926` | `3.387` | ~1.0x | **2.3x** |
| `list_accounts` | `4.511` (`account_balance`) | `123.535` | **`0.656`** | **188.3x** | **6.9x** |
| `get_dashboard` | `147.571` | `795.171` | **`53.803`** | **14.8x** | **2.7x** |
| `transaction_search_filter (50)` | `20.407` | `6.629` | **`0.736`** | **9.0x** | **27.7x** |
| `get_income_report (12-mo)` | `312.728` | `474.628` | **`31.490`** | **15.1x** | **9.9x** |
| `get_expense_report (12-mo)` | *(combined above)* | `473.995` | **`39.088`** | **12.1x** | **8.0x** |
| `get_category_report (12-mo)` | `36.556` | `430.588` | **`40.030`** | **10.8x** | ~0.9x (incl. ledger recon) |
| `get_cash_flow_report (12-mo)` | `33.964` | `371.736` | **`34.495`** | **10.8x** | ~1.0x (incl. ledger recon) |
| `get_net_worth` | `28.518` | `117.627` | **`0.097`** | **1,212.6x** | **294.0x** |
| **1,000-Row CSV Import (Total)** | **`15,776.84`** | `950.40` | **`548.80`** | **1.7x** | **28.7x** |

---

## 4. Observed Operation Latencies Across Dataset Tiers (`--release`)

### 4.1 Tier: `1,000` Transactions (`2.82 MB`, `n = 15`)

| Operation | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|
| `create_transaction` | 3.253 | 3.654 | 14.640 | 4.483 | 14.640 |
| `list_accounts` | 0.132 | 0.134 | 0.144 | 0.135 | 0.144 |
| `get_dashboard` | 5.768 | 6.382 | 7.665 | 6.488 | 7.665 |
| `transaction_search_filter (50)` | 0.507 | 0.527 | 0.718 | 0.557 | 0.718 |
| `get_income_report (12-mo)` | 5.702 | 5.879 | 6.253 | 5.908 | 6.253 |
| `get_expense_report (12-mo)` | 6.621 | 6.903 | 7.429 | 6.916 | 7.429 |
| `get_category_report (12-mo)` | 6.679 | 6.995 | 11.415 | 7.334 | 11.415 |
| `get_cash_flow_report (12-mo)` | 8.734 | 9.018 | 10.473 | 9.235 | 10.473 |
| `get_net_worth` | 0.091 | 0.095 | 0.134 | 0.101 | 0.134 |

### 4.2 Tier: `10,000` Transactions (`22.20 MB`, `n = 15`)

| Operation | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|
| `create_transaction` | 3.019 | 3.387 | 4.057 | 3.428 | 4.057 |
| `list_accounts` | 0.616 | 0.656 | 0.808 | 0.668 | 0.808 |
| `get_dashboard` | 48.637 | 53.803 | 60.807 | 53.599 | 60.807 |
| `transaction_search_filter (50)` | 0.717 | 0.736 | 0.897 | 0.783 | 0.897 |
| `get_income_report (12-mo)` | 29.323 | 31.490 | 33.808 | 31.389 | 33.808 |
| `get_expense_report (12-mo)` | 38.246 | 39.088 | 42.910 | 39.563 | 42.910 |
| `get_category_report (12-mo)` | 37.723 | 40.030 | 41.921 | 39.932 | 41.921 |
| `get_cash_flow_report (12-mo)` | 32.981 | 34.495 | 40.508 | 35.108 | 40.508 |
| `get_net_worth` | 0.093 | 0.097 | 0.115 | 0.099 | 0.115 |

### 4.3 Tier: `100,000` Transactions (`220.66 MB`, `n = 10`, measured prior to final `compute_report_reconciliation` SQL consolidation & 128 MB cache raise)

| Operation | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|
| `create_transaction` | 31.582 | 36.069 | 40.149 | 35.721 | 40.149 |
| `list_accounts` | 7.558 | 7.731 | 8.004 | 7.746 | 8.004 |
| `get_dashboard` | 1,517.055 | 1,699.794 | 2,061.911 | 1,744.585 | 2,061.911 |
| `transaction_search_filter (50)` | 0.792 | 0.817 | 0.959 | 0.838 | 0.959 |
| `get_income_report (12-mo)` | 7,200.504 | 7,369.537 | 7,825.229 | 7,409.159 | 7,825.229 |
| `get_expense_report (12-mo)` | 7,299.074 | 7,837.701 | 8,140.610 | 7,734.374 | 8,140.610 |
| `get_category_report (12-mo)` | 7,254.892 | 7,743.231 | 8,252.470 | 7,690.888 | 8,252.470 |
| `get_cash_flow_report (12-mo)` | 6,464.705 | 7,184.060 | 8,096.327 | 7,089.518 | 8,096.327 |
| `get_net_worth` | 0.093 | 0.096 | 0.124 | 0.101 | 0.124 |

### 4.4 `1,000,000`-Transaction Observations & Scaling Behavior
- Seeding from `100,000` → `1,000,000` transactions (`2,000,000` ledger postings) completed in **`173,492.20 ms` (`5,188 tx/s`)**, confirming sustained indexed write throughput and bounded process working set (`PeakWorkingSet64` = **`332.93 MB`**).
- Keyset-paginated transaction browsing (`transaction_search_filter (50)`) stayed sub-millisecond across `1k` (`0.527 ms`), `10k` (`0.736 ms`), and `100k` (`0.817 ms`) due to keyset cursor pagination + covering index `ix_txn_arch_date_id`.
- Uncached 12-month full-period ledger reconciliation reports exceed interactive latency once the SQLCipher index working set grows past the in-memory page cache (`220 MB+`) under software AES-256-CBC (`OPENSSL_NO_ASM=1`). The 1M per-operation report loop exceeded the 40-minute background benchmark window and was not re-run per project runtime constraints. Recommended future improvement: pre-aggregated monthly ledger materialization or hardware-accelerated OpenSSL (`nasm` enabled on CI release runners).

---

## 5. Bulk CSV Import & Encrypted Portable Backup Latency

| Workflow | Measured Breakdown | Total Elapsed |
|---|---|---:|
| **1,000-Row CSV Import (into 10k Workspace)** | `stage_import`: `110.69 ms` · `commit_import_job` (single atomic tx): `438.11 ms` | **`548.80 ms`** (vs 0.1.0 `15,776.84 ms` → **28.7x faster**) |
| **Portable Encrypted `.zip` Backup (~11k Tx DB)** | Online backup + Argon2id rekey + zip + `verify_backup` | **`3,628.64 ms`** (`26,328.66 KB` `.zip`) |
| **Backup Verification (`verify_backup`)** | Unzip + SHA-256 + Argon2id + decrypt + `quick_check` + `reconcile_ledger` | **`856.37 ms`** |

---

## 6. SQLite `EXPLAIN QUERY PLAN` Audit

Verified on `10,000`-transaction dataset in release mode:

- **`account_balances_fast`**:
  - `SEARCH a USING INDEX ix_account_arch_order (is_archived=?)`
  - `SEARCH la USING INDEX uq_ledger_account_owner (owner_type=? AND owner_id=?) LEFT-JOIN`
  - `CORRELATED SCALAR SUBQUERY 1`
  - `SEARCH p USING COVERING INDEX ix_posting_cov_la_je_amt (ledger_account_id=?)`
- **`transactions_keyset`**:
  - `SEARCH t USING COVERING INDEX ix_txn_arch_date_id (is_archived=?)`
  - `USE TEMP B-TREE FOR RIGHT PART OF ORDER BY`
- **`report_day_bucket`**:
  - `SEARCH txn_transaction USING COVERING INDEX ix_txn_report_cov (is_archived=? AND status=? AND transaction_type=? AND occurred_on>? AND occurred_on<?)`
  - `USE TEMP B-TREE FOR ORDER BY`
- **`report_category_union`**:
  - `SEARCH t USING COVERING INDEX ix_txn_report_cov (is_archived=? AND status=? AND transaction_type=? AND occurred_on>? AND occurred_on<?)`
  - `UNION ALL`
  - `SEARCH t USING INDEX ix_txn_report_cov (is_archived=? AND status=? AND transaction_type=? AND occurred_on>? AND occurred_on<?)`
  - `SEARCH s USING INDEX ix_txn_split_tx_cat (transaction_id=?)`
- **`report_reconciliation_ledger`**:
  - `SEARCH je USING COVERING INDEX ix_journal_entry_cov_stat_date_id (status=? AND effective_date>? AND effective_date<?)`
  - `SEARCH p USING COVERING INDEX ix_posting_cov_je_la_curr_amt (journal_entry_id=?)`
  - `SEARCH la USING INDEX sqlite_autoindex_ledger_account_1 (id=?)`
- **`cash_flow_monthly`**:
  - `SEARCH txn_transaction USING COVERING INDEX ix_txn_report_cov (is_archived=? AND status=? AND transaction_type=? AND occurred_on>? AND occurred_on<?)`
