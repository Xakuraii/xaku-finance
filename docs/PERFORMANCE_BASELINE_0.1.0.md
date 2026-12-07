# XakuFinance 0.1.0 Performance Baseline Report

**Measurement Date:** 2026-12-07  
**Branch:** `refactor/desktop-v1`  
**Script:** [`benchmarks/baseline_v0_1_0.py`](../benchmarks/baseline_v0_1_0.py)

---

## 1. Environment & Hardware

| Component | Specification |
|---|---|
| **CPU** | Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz (6 Cores / 12 Threads) |
| **RAM** | 15.83 GB |
| **OS** | Microsoft Windows 11 Home Single Language 10.0.26300 (64-bit) |
| **Backend Runtime** | Python 3.12.10, Django 5.2.19 (`config.settings.test`, `DEBUG = False`) |
| **Database** | PostgreSQL 16 (7 local processes; localhost TCP) |
| **Frontend Toolchain** | Node.js v24.22.3, npm 11.19.1, Vite 6.0.0, Vitest 2.1.9 |

### Methodology Notes
- Benchmarks were executed directly against Django service functions and ORM selectors inside an isolated disposable test database (`setup_databases` / `teardown_databases`), never touching the user's primary PostgreSQL database.
- Because functions are invoked in-process (bypassing HTTP/WSGI/JSON serialization and JWT middleware), HTTP transport + DRF serializer overhead is **not** included in these latencies; real-world HTTP requests incur additional network/serialization cost.
- Each operation executed warmup iterations (`warmup = 2..3`) followed by `n = 15..20` timed iterations using `time.perf_counter()`.

---

## 2. Startup & Memory Baseline

| Metric | Measured Value | Notes |
|---|---|---|
| **Django cold import + `django.setup()`** | **691.99 ms** | Excludes PostgreSQL service startup and Gunicorn/Uvicorn worker boot |
| **Python process idle RSS (before `django.setup`)** | **12.65 MB** | Windows `WorkingSetSize` |
| **Python process RSS (after `django.setup`)** | **53.08 MB** | Single Django process without Gunicorn/Celery/Redis workers |
| **Local PostgreSQL server WorkingSet** | **92.27 MB** | Across 7 `postgres.exe` processes |
| **Combined 0.1.0 Backend + DB baseline (idle)** | **~145.35 MB** | Excludes browser tab memory (~150–300+ MB) and Redis/Celery if run in Docker |

---

## 3. Dataset Seeding Throughput (Sequential `create_transaction`)

| Dataset Scale | Total Elapsed | Avg Throughput |
|---|---|---|
| **Seed ~1,000 transactions** (`seed_workspace` + remaining) | **8,076.63 ms** (8.08 s) | ~116 tx/s |
| **Seed +9,000 transactions (to 10,000 total)** | **84,299.38 ms** (84.30 s) | ~107 tx/s |

---

## 4. Operation Latencies — 1,000 vs 10,000 Transactions

### 4.1 Dataset: 1,000 Transactions (`tx_count = 1,000`)

| Operation | `n` | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `create_transaction` | 20 | 7.996 | 10.588 | 14.554 | 10.242 | 14.554 |
| `account_balance` | 20 | 1.781 | 1.910 | 2.670 | 2.112 | 2.670 |
| `assemble_dashboard` | 15 | 105.221 | 117.331 | 146.254 | 122.878 | 146.254 |
| `transaction_search_filter` (top 50) | 20 | 7.827 | 8.096 | 9.747 | 8.345 | 9.747 |
| `report_income_expense` (12-mo) | 15 | 36.302 | 48.673 | 78.582 | 48.652 | 78.582 |
| `report_category` (12-mo) | 15 | 10.888 | 11.925 | 16.780 | 12.882 | 16.780 |
| `report_cash_flow` (12-mo) | 15 | 9.557 | 9.879 | 10.136 | 9.828 | 10.136 |
| `calculate_net_worth` | 15 | 21.009 | 21.361 | 25.332 | 21.641 | 25.332 |

### 4.2 Dataset: 10,000 Transactions (`tx_count = 10,000`)

| Operation | `n` | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `create_transaction` | 20 | 7.758 | 7.920 | 9.651 | 8.025 | 9.651 |
| `account_balance` | 20 | 4.239 | 4.511 | 6.161 | 4.899 | 6.161 |
| `assemble_dashboard` | 15 | 142.266 | 147.571 | 163.294 | 148.316 | 163.294 |
| `transaction_search_filter` (top 50) | 20 | 19.829 | 20.407 | 21.940 | 20.501 | 21.940 |
| `report_income_expense` (12-mo) | 15 | 291.735 | 312.728 | 401.926 | 318.905 | 401.926 |
| `report_category` (12-mo) | 15 | 35.937 | 36.556 | 51.844 | 37.651 | 51.844 |
| `report_cash_flow` (12-mo) | 15 | 32.453 | 33.964 | 43.941 | 34.559 | 43.941 |
| `calculate_net_worth` | 15 | 27.863 | 28.518 | 29.153 | 28.543 | 29.153 |

---

## 5. Bulk CSV Import (1,000 Rows into 10,000-Tx Workspace)

| Stage | Measured Time (ms) | Notes |
|---|---:|---|
| `stage_csv_import` | **198.96 ms** | Parse + hash 1,000 rows |
| `detect_duplicates` | **1,192.86 ms** | Per-row ORM queries against 10k tx window (N+1 queries) |
| `commit_import_job` (1,000 tx) | **14,385.02 ms** | Calls `create_transaction()` per row (14.4s for 1,000 rows) |
| **Total 1,000-row import** | **15,776.84 ms** (15.78 s) | Linearly degrades at ~15.8s per 1k rows |

---

## 6. Key Bottlenecks Identified for 1.0.0 Rust Architecture

1. **`report_income_expense` O(N) Python ORM row loop (`312.7 ms` p50 / `401.9 ms` p95 at 10k rows)**: `get_income_expense_report()` fetches all `Transaction` ORM objects into Python memory and loops in Python instead of SQL `GROUP BY strftime('%Y-%m', occurred_on)` + currency conversion. At 100k–1M rows this becomes multi-second.
2. **Bulk CSV import (`15.78 s` for 1,000 rows)**: `detect_duplicates` runs per-row DB queries (`1.19 s`), and `commit_import_job` runs 1,000 separate ORM service transactions (`14.39 s`). Rust batched SQLite transactions + single-pass indexed duplicate lookup will cut this by an order of magnitude.
3. **`assemble_dashboard` (`147.6 ms` p50 / `163.3 ms` p95 at 10k rows)**: Executes sequential per-account and per-budget N+1 query loops.
4. **Baseline Test Suites (0.1.0)**:
   - Backend pytest (`backend/.venv/Scripts/python.exe -m pytest -q`): **308 passed in 58.68 s**.
   - Frontend vitest (`cd frontend && npm run test`): **19 files, 49 passed in 27.54 s**.
