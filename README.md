<div align="center">

<img src="frontend/public/XakuFinance.svg" alt="XakuFinance Logo" width="112" />

# XakuFinance

**Open-source, local-first Windows desktop personal finance manager**  
*Rust + Embedded SQLCipher engine · Double-entry ledger · USD/KHR multi-currency · Zero telemetry*

<p>
  <a href="https://github.com/Xakuraii/xaku-finance/releases/tag/v1.0.0">
    <img src="https://img.shields.io/badge/release-v1.0.0-f0b90b?style=flat-square" alt="Release v1.0.0" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6?style=flat-square&logo=windows" alt="Windows 10/11 x64" />
  <img src="https://img.shields.io/badge/stack-Tauri%202%20%7C%20React%2019%20%7C%20Rust%20%7C%20SQLCipher-111827?style=flat-square" alt="Tech Stack" />
</p>

<p>
  <a href="#what-is-xakufinance">What is XakuFinance?</a> •
  <a href="#download--installation">Download</a> •
  <a href="#whats-new-in-v100">What&apos;s New in v1.0.0</a> •
  <a href="#core-capabilities">Core Capabilities</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#development--build-from-source">Build from Source</a> •
  <a href="#documentation">Docs</a>
</p>

</div>

---

## What is XakuFinance?

**XakuFinance** is a fast, private, offline-capable Windows 10/11 desktop **personal finance management application** engineered to track your money, control monthly spending, grow savings, and keep complete ownership of your financial data on your own computer.

### Why I Built It
Every month, money disappears into small impulse purchases, forgotten expenses, and untracked transfers without realizing where it went until the balance is already low. Most finance tools push monthly cloud subscriptions, sell user analytics, lock serious budgeting behind paywalls, or handle multi-currency cash poorly—especially when managing **USD and KHR** side by side.

**XakuFinance solves this directly on your PC**—replacing guesswork with strict double-entry accounting, category spending discipline, Safe-to-Spend pacing, and full multi-currency tracking inside a lightweight native desktop app with zero servers, zero online accounts, and `$0` hosting cost.

### Built for Real Money Control
- **More than a simple expense list:** Every account balance, transfer, split transaction, savings allocation, and loan repayment posts balanced debits and credits inside an immutable double-entry ledger.
- **Strict spending awareness before overspending:** Pair monthly category budgets and positive-only rollover with live **Safe-to-Spend** and **Daily Allowance** pacing calibrated to your recurring obligations and savings earmarks.
- **100% local & encrypted on your device:** No sign-up walls or cloud sync servers—your vault opens straight to the dashboard and stores everything in an AES-256 **SQLCipher** database unlocked automatically by Windows Credential Manager.

---

## What's New in v1.0.0

Version **1.0.0** completes the full re-architecture from **v0.1.0 (Python / Django / PostgreSQL)** into a standalone **Tauri 2 + Rust + Embedded SQLCipher** desktop application—delivering dramatically lower latency, full offline privacy, and end-to-end feature parity:

- **🦀 Pure Rust Core & Embedded SQLCipher 4:** Eliminates Python runtimes and external PostgreSQL servers completely. Cold startup completes in **39.74 ms** and cached Net Worth queries run in **0.097 ms** at 10,000 transactions with `PRAGMA cipher_version` active and `WAL` + `synchronous = FULL` durability.
- **⚖️ Exact Integer Minor Units (`i64`) & Immutable Ledger Triggers:** Replaces floating-point drift with signed 64-bit integer arithmetic and `rust_decimal` (`ROUND_HALF_UP`). SQLite triggers prevent tampering and reject unbalanced journal entries (`SUM(amount_minor) == 0` per currency).
- **💱 Native USD, KHR & Configurable Currencies:** Track `USD` (`2` decimals), `KHR` (`0` decimals), or custom ISO currencies (`0..=4` decimal digits), switch header display modes (**USD**, **Dual**, **KHR**) with persisted historical FX rates, and track explicit FX spreads without silent `1:1` mixing.
- **⚡ Virtualized Ledger, Splits, Tags & Necessity Tracking:** Keyset-paginated 60 FPS virtualized transaction table (`@tanstack/react-virtual`), multi-category splits, custom tags/categories manager, optimistic locking, necessity levels (`essential`, `important`, `lifestyle`, `unplanned`), and append-only audit history.
- **📊 Safe-to-Spend, Daily Allowance & 9-Widget Dashboard:** Obsidian (`#0B0E11`) and Gold (`#F0B90B`) dashboard with customizable layout, Safe-to-Spend pacing, recurring obligations tracking, Emergency Fund runway calculator, historical Net Worth charts (`fx_effect_minor`), 8 reconciled reports, and deterministic offline Smart Insights.
- **🎯 Earmark-Capped Savings & Debt Amortization:** Linked-account and virtual earmark savings goals enforce available spendable capacity so funds cannot be double-counted, alongside principal/interest/fee debt repayments, accrued interest logs, and amortization projections.
- **📥 Multi-Step Imports & Formula-Safe Exports:** Import CSV and Excel (`.xlsx` / `.xls`) files with currency symbol parsing, column mapping, and duplicate review; export cleanly via native Save dialogs to CSV, Excel, PDF, and JSON with spreadsheet formula-injection sanitization.
- **🔐 Portable Argon2id Backups & 0.1.0 Migration:** Export cross-device `.zip` backups (`xakufinance-backup-v1`) rekeyed via Argon2id with SHA-256 verification and atomic rollback, migrate legacy 0.1.0 PostgreSQL JSON exports (`xakufinance-legacy-export-v1`), and enable optional local PIN/password App Lock anytime in Settings.
- **🌐 Dual-Mode Web Introduction & Download Page:** Launching the frontend in a browser serves a dedicated introduction and verified download landing page, while the desktop executable launches straight into your financial dashboard.

---

## Core Capabilities

| Module | Key Features | Financial & Privacy Guarantees |
| :--- | :--- | :--- |
| **Accounts & Transfers** | Checking, cash, savings, credit, opening balances, same-currency & cross-currency transfers | Balances derived exclusively from posted ledger entries; explicit FX conversion spread |
| **Transactions & Splits** | Search, date/category/tag filters, multi-category splits, reversal archive/restore | Zero-sum double-entry validation, optimistic `version` locking, immutable audit log |
| **Budgets & Pacing** | Monthly & custom financial periods, rollover toggle, Safe-to-Spend, Daily Allowance | Single-currency precision; real-time pacing factoring recurring bills & savings |
| **Savings & Emergency Fund** | Linked account & earmark goals, progress & target projections, runway calculator | Enforces available unallocated balance so savings earmarks never over-allocate cash |
| **Debts & Liabilities** | Disbursements, principal/interest/fee splits, accrued interest ledger, payoff timeline | Accurate APR modeling alongside ledger-verified outstanding principal |
| **Analytics & Reports** | Income vs. Expense, Cash Flow, Category Breakdown, Net Worth history, CSV/XLSX/PDF/JSON | Reconciled directly against ledger postings; zero third-party telemetry or network calls |

> [!NOTE]
> XakuFinance operates **100% offline** with zero mandatory internet access, cloud sync servers, or remote accounts. Your financial ledger stays encrypted inside `%LOCALAPPDATA%/XakuFinance/`.

---

## Download & Installation

Pre-built 64-bit Windows packages embed everything inside a single lightweight installer—no Python, PostgreSQL, or Node.js required.

| Artifact | Format | Size | Notes |
| :--- | :--- | :--- | :--- |
| **NSIS Installer** | `XakuFinance_1.0.0_x64-setup.exe` | **9.88 MiB** | Recommended per-user Windows 10/11 installer (no admin required, embedded WebView2 bootstrapper) |
| **MSI Package** | `XakuFinance_1.0.0_x64_en-US.msi` | **12.82 MiB** | Standard Windows Installer package for workstation & manual deployments |

Download the latest release from **[GitHub Releases](https://github.com/Xakuraii/xaku-finance/releases/tag/v1.0.0)** or preview the built-in **[XakuFinance Web Landing Page](frontend/src/features/landing/landing-page.tsx)** (`.\scripts\run.ps1 web`).

### Windows SmartScreen & Checksum Verification
Because open-source desktop releases are self-signed/unsigned, Windows Defender SmartScreen may display an initial warning—click **More info → Run anyway**, verify `Get-FileHash` against `SHA256SUMS.txt` on the release page, or build directly from source below.

### System Requirements
- **OS:** Windows 10 / Windows 11 (64-bit x64) · *(macOS & Linux builds planned)*
- **Runtime:** Microsoft Edge WebView2 (bundled bootstrapper included in installer)
- **Hosting / Account Cost:** `$0` (no servers or accounts needed)

---

## Architecture

XakuFinance replaces multi-process web servers with a unified Tauri 2 desktop binary backed by a pure Rust financial domain engine and encrypted local SQLite storage:

```mermaid
flowchart LR
    UI["React 19 + TypeScript + Vite UI\n(Virtualized Ledger, Recharts, Obsidian/Gold Tokens)"]
    IPC["Tauri 2 Typed IPC Bridge\n(Strict Offline CSP & Least-Privilege Capabilities)"]
    RS["Rust Domain Engine (xakufinance_lib)\n(Double-Entry Ledger, i64 Minor Units, rust_decimal)"]
    DB["Embedded SQLCipher 4 (WAL Mode)\n(SQLite Triggers, Covering Indexes, Windows Keyring)"]
    IO["Local Portable I/O\n(Argon2id .zip Backups, CSV/XLSX/PDF/JSON Exports)"]

    UI <-->|"Typed invoke()"| IPC
    IPC <-->|"112+ Commands"| RS
    RS <-->|"128 MB Decrypted Cache"| DB
    RS <--> IO
```

### Technical Stack

| Layer | Technology |
| :--- | :--- |
| **Desktop Shell** | Tauri 2 (`single-instance`, `window-state`, `dialog`, `notification`, `opener`, `process`) |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, TanStack Query, TanStack Virtual, React Hook Form + Zod, `@fontsource/*` |
| **Backend Engine** | Stable Rust (`xakufinance_lib`, Tokio, Serde, `thiserror`, `tracing`) |
| **Database & Crypto** | Embedded SQLite 3 + SQLCipher 4 (`rusqlite 0.32`), OS keyring (`keyring`), Argon2id (`argon2`), SHA-256 (`sha2`), `zip` |
| **Financial Math** | Signed 64-bit integer minor units (`i64`), `rust_decimal` (`ROUND_HALF_UP`), `chrono`, `chrono-tz` |
| **Import / Export** | `csv`, `calamine` (`.xlsx` / `.xls`), `rust_xlsxwriter`, `pdf-writer`, `serde_json` |

---

## Repository Structure

```text
XakuFinance/
├── .github/workflows/            # GitHub Actions CI & Windows NSIS/MSI release workflows
├── docs/                         # Architecture, DB, accounting invariants, IPC & release docs
├── frontend/
│   ├── public/                   # Offline brand assets (XakuFinance.svg, theme-init.js)
│   ├── src/
│   │   ├── app/                  # Router (Desktop Dashboard / Web Landing), shell layout
│   │   ├── components/           # Accessible UI primitives, BrandLogo, ErrorBoundary
│   │   ├── features/             # Domain modules (accounts, analytics, backup, budgets, categories, dashboard, debts, emergency-fund, imports, landing, migration, notifications, privacy, savings, settings, transactions, transfers)
│   │   ├── lib/                  # IPC bridge, workspace & currency contexts, money helpers
│   │   └── styles/               # Tailwind CSS v4 & Obsidian/Gold design tokens
│   ├── index.html
│   └── package.json
├── scripts/
│   ├── run.ps1                   # Unified runner: all (default), desktop, web, dev, test, build
│   └── run.bat                   # Double-click Windows wrapper forwarding CLI flags to run.ps1
├── src-tauri/
│   ├── benches/                  # Criterion micro-benchmarks
│   ├── capabilities/             # Tauri least-privilege capability rules
│   ├── examples/                 # Scale benchmark harness (1k–1M transactions)
│   ├── icons/                    # Generated Windows .ico, macOS .icns, PNG icons
│   ├── migrations/               # Embedded SQLite/SQLCipher schema migrations (0001, 0002)
│   ├── src/                      # Pure Rust domain, ledger, backup, security & Tauri IPC
│   ├── tests/                    # 7 Rust integration & property-based test suites
│   ├── Cargo.toml
│   └── tauri.conf.json
├── tests/fixtures/               # Legacy 0.1.0 migration parity fixtures
├── GLOSSARY.md                   # Financial domain terminology
├── LICENSE                       # MIT License
└── package.json                  # Root Tauri CLI & workspace scripts
```

---

## Development & Build from Source

### Prerequisites
- **Windows 10 / 11** (`x86_64-pc-windows-msvc`)
- **Rust toolchain** (`>= 1.77`) + **Visual Studio Build Tools 2022** (*Desktop development with C++*)
- **Node.js `>= 20`** & **npm**
- **Perl** (XAMPP `C:\xampp\perl\bin` or Strawberry Perl — configured automatically by `scripts/run.ps1` for bundled SQLCipher/OpenSSL compilation)

### Unified Runner (`scripts/run.ps1`)

Everything runs from one unified script under [`scripts/`](scripts/):

```powershell
# 1. Clone the repository
git clone https://github.com/Xakuraii/xaku-finance.git
cd xaku-finance

# 2. Launch BOTH the desktop app and the web landing page (default)
.\scripts\run.ps1

# Or run individual targets:
.\scripts\run.ps1 desktop     # Launch desktop binary directly (no build unless -Rebuild)
.\scripts\run.ps1 web         # Open the web landing page at http://localhost:5173
.\scripts\run.ps1 dev         # Start hot-reload Tauri + Vite development mode (-OpenWeb optional)
```

### Tests, Linting & Packaging

```powershell
# Run all 6 verification gates (tsc, Vitest, Vite build, cargo fmt, clippy, cargo test)
.\scripts\run.ps1 test

# Build production Windows release binary + NSIS (.exe) & MSI installers
.\scripts\run.ps1 build
```

Output installers are written to `src-tauri/target/release/`:
- `xakufinance.exe` (Release Desktop Binary)
- `bundle/nsis/XakuFinance_1.0.0_x64-setup.exe` (NSIS Setup Installer)
- `bundle/msi/XakuFinance_1.0.0_x64_en-US.msi` (MSI Package)

---

## Documentation

Full documentation index: **[docs/README.md](docs/README.md)**

| Document | Description |
| :--- | :--- |
| **[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)** | Modular desktop monolith, Tauri 2 host, plugins, and IPC boundaries |
| **[docs/architecture/DATABASE.md](docs/architecture/DATABASE.md)** | SQLite 3 + SQLCipher AES-256 schema (`v1`–`v2`), PRAGMAs, triggers & indexes |
| **[docs/architecture/ACCOUNTING_RULES.md](docs/architecture/ACCOUNTING_RULES.md)** | Immutable double-entry invariants, `i64` minor units & multi-currency FX math |
| **[docs/IPC_SPECIFICATION.md](docs/IPC_SPECIFICATION.md)** | Typed Tauri 2 IPC command reference and `AppError` envelopes |
| **[docs/architecture/SECURITY.md](docs/architecture/SECURITY.md)** | SQLCipher keystore, Argon2id App Lock, portable backup KDF & offline CSP |
| **[docs/BACKUP_AND_RESTORE.md](docs/BACKUP_AND_RESTORE.md)** | Portable `.zip` encrypted backups, SHA-256 verification & atomic restore |
| **[docs/MIGRATION_GUIDE.md](docs/MIGRATION_GUIDE.md)** | Migrating XakuFinance 0.1.0 PostgreSQL exports safely into 1.0.0 |
| **[docs/PERFORMANCE.md](docs/PERFORMANCE.md)** | Benchmark methodology & measured latencies across `1k`–`1M` transactions |
| **[docs/FEATURE_PARITY.md](docs/FEATURE_PARITY.md)** | Complete `0.1.0 → 1.0.0` feature migration matrix & 21 resolved defects |
| **[docs/PRIVACY.md](docs/PRIVACY.md)** | Local-first data guarantees, zero telemetry & workspace reset flow |
| **[docs/RELEASE_GUIDE.md](docs/RELEASE_GUIDE.md)** | Windows build prerequisites & automated GitHub Actions release pipeline |
| **[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)** | Build environment, Credential Manager & recovery troubleshooting |

---

## Privacy & Data Ownership

- **Zero Telemetry & Local-First:** Accounts, transactions, FX rates, budgets, and backups never leave your computer.
- **User-Owned Database & Keys:** Your SQLCipher database lives on your drive, protected by a 256-bit key in Windows Credential Manager, with portable passphrase-encrypted `.zip` exports whenever you want to back up or move machines.

---

## License

Released under the **[MIT License](LICENSE)** · Copyright © 2026 **Xakuraii**.
