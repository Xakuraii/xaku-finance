# XakuFinance

**Track your money. Control your spending. Build your savings. Own your financial data.**

XakuFinance **1.0.0** is a fast, privacy-first, offline-capable desktop personal finance application built with **Tauri 2**, **Rust**, **embedded SQLCipher (SQLite)**, and **React 19 + TypeScript**.

> Zero servers · Zero accounts · Zero hosting cost · AES-256 encrypted local database

---

## Core Capabilities

- **Immutable Double-Entry Ledger:** Every account balance, transfer, savings contribution, debt repayment, and financial report derives from balanced postings (`SUM(amount_minor) == 0` per currency) guarded by SQLite triggers and exact integer minor units (`i64` + `rust_decimal` `ROUND_HALF_UP`).
- **Multi-Currency First (USD, KHR & Custom Currencies):** Supports arbitrary configurable currencies (`0..=4` minor digits), persisted historical FX rates, explicit transfer spreads, and strict no-silent-1:1 conversion guarantees.
- **Complete Personal Finance Suite:**
  - Accounts & liability opening balances with statement reconciliation
  - Keyset-paginated, virtualized Transactions ledger (`@tanstack/react-virtual`) with multi-category splits, tags, necessity levels (`essential`, `important`, `lifestyle`, `unplanned`), optimistic locking, and append-only audit history
  - Same-currency and cross-currency internal transfers
  - Category budgets with custom financial periods & positive-only rollover
  - Savings goals (`linked_account` & `earmark` modes with spendable balance capacity enforcement)
  - Debt & liability tracking with simple/compound payoff projections
  - Customizable 9-widget Financial Dashboard (`#0B0E11` obsidian & `#F0B90B` gold)
  - Net Worth history (`fx_effect_minor`), Safe-to-Spend, Daily Allowance, Emergency Fund planner, 8 reconciled reports, and deterministic offline Financial Insights
  - Multi-step CSV & Excel (`.xlsx`/`.xls`) import with duplicate review, plus CSV, Excel, PDF, and JSON export (formula-injection protected)
- **Built-In Portable Encrypted Backups (`xakufinance-backup-v1`):** Passphrase-protected Argon2id-rekeyed `.zip` archives for cross-device recovery, SHA-256 verification, atomic restore, and scheduled auto-backups.
- **Legacy 0.1.0 Migration (`xakufinance-legacy-export-v1`):** Built-in verified staging importer for migrating existing XakuFinance 0.1.0 PostgreSQL data cleanly into 1.0.0 SQLCipher.
- **Optional App Lock:** Disabled-by-default local Argon2id PIN/password session lock stored separately from OS Credential Manager SQLCipher key management.

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Desktop Shell** | Tauri 2 (`single-instance`, `window-state`, `dialog`, `notification`, `opener`, `process`) |
| **Backend** | Stable Rust (`xakufinance_lib`), 112 typed IPC commands |
| **Database & Crypto** | Embedded SQLite 3 + SQLCipher 4 (`rusqlite`), OS keyring (`keyring`), Argon2id (`argon2`), SHA-256 (`sha2`), `zip` |
| **Financial Math** | Signed 64-bit minor units (`i64`) + `rust_decimal` (`ROUND_HALF_UP`), `chrono`, `chrono-tz` |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, TanStack Virtual, React Hook Form + Zod, `@fontsource/*` |
| **Import / Export** | `csv`, `calamine` (`.xlsx`/`.xls`), `rust_xlsxwriter`, `pdf-writer`, `serde_json` |

---

## Documentation Map

Full index: [`docs/README.md`](docs/README.md)

| Document | Topic |
|---|---|
| [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) | Desktop modular monolith & Tauri IPC bridge |
| [`docs/architecture/DATABASE.md`](docs/architecture/DATABASE.md) | SQLite + SQLCipher schema v1–v2, PRAGMAs, triggers & indexes |
| [`docs/architecture/ACCOUNTING_RULES.md`](docs/architecture/ACCOUNTING_RULES.md) | Double-entry invariants, minor units & FX rules |
| [`docs/api/IPC_SPECIFICATION.md`](docs/api/IPC_SPECIFICATION.md) | Complete specification of all 112 Tauri IPC commands |
| [`docs/architecture/SECURITY.md`](docs/architecture/SECURITY.md) | Encryption, OS keystore, App Lock, CSP & dependency audit |
| [`docs/BACKUP_AND_RESTORE.md`](docs/BACKUP_AND_RESTORE.md) | Portable `.zip` backups, SHA-256 checks & atomic restore |
| [`docs/MIGRATION_GUIDE.md`](docs/MIGRATION_GUIDE.md) | Migrating 0.1.0 JSON exports safely into 1.0.0 |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Benchmark methodology & measured results (`1k`–`1M` rows) |
| [`docs/FEATURE_PARITY.md`](docs/FEATURE_PARITY.md) | 0.1.0 → 1.0.0 parity matrix & 21 repaired defects |
| [`docs/PRIVACY.md`](docs/PRIVACY.md) | Local storage guarantees & offline data ownership |
| [`docs/RELEASE_GUIDE.md`](docs/RELEASE_GUIDE.md) | Developer setup, quality gates & Windows packaging |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Windows build env & recovery troubleshooting |

---

## Quick Launch & Scripts (Windows x64)

Everything lives in one unified runner under [`scripts/`](scripts/) (`scripts/run.ps1` + double-click wrapper `scripts/run.bat`), which automatically configures the Windows Perl/OpenSSL environment and dependencies:

| Action | Command |
|---|---|
| **Launch both Desktop app + Web landing page** (default) | `.\scripts\run.ps1` *(or double-click `scripts\run.bat`)* |
| **Launch Desktop app only** (`xakufinance.exe`, auto-rebuilds if stale) | `.\scripts\run.ps1 desktop` |
| **Launch Web landing page only** (`http://localhost:5173`) | `.\scripts\run.ps1 web` |
| **Start hot-reload Tauri + Vite dev mode** | `.\scripts\run.ps1 dev` *(add `-OpenWeb` to open browser)* |
| **Run all frontend + Rust checks & tests** | `.\scripts\run.ps1 test` |
| **Build release `.exe` + NSIS/MSI installers** | `.\scripts\run.ps1 build` |

---

## Development Setup (Manual)

Prerequisites: Rust `>= 1.77` (`x86_64-pc-windows-msvc`), Visual Studio C++ Build Tools, Node.js `>= 20`, and Perl (for bundled SQLCipher/OpenSSL compilation).

```powershell
# 1. Install frontend and root Tauri CLI dependencies
npm install
npm --prefix frontend install

# 2. Configure Perl/OpenSSL environment in PowerShell for bundled SQLCipher
$env:PATH = "C:\xampp\perl\bin;" + $env:PATH
$env:PERL = "C:\xampp\perl\bin\perl.exe"
$env:OPENSSL_NO_ASM = "1"

# 3. Launch XakuFinance Desktop in development mode
npm run dev
```

### Verification Commands

```powershell
npm run frontend:typecheck
npm run frontend:test
npm run frontend:build

cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

### Release Build

```powershell
npm run build
```

---

## License

Preserved under the open-source [MIT License](LICENSE).
