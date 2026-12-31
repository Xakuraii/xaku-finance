# XakuFinance — Comprehensive Project Overview

> **Single Source of Truth:** This document reflects the actual implementation of **XakuFinance v1.0.0** as inspected directly from source code, migrations, configurations, tests, and build artifacts on branch `develop` (commit `9a553555ac4152386690ea9db26dae6022ccd1a8`). Existing documentation contradictions are explicitly identified and reconciled against code.

---

## Table of Contents

- [01. Project Overview](#01-project-overview)
- [02. Technology Stack](#02-technology-stack)
- [03. Architecture and System Design](#03-architecture-and-system-design)
- [04. Project Structure](#04-project-structure)
- [05. Complete Feature and Capability Inventory](#05-complete-feature-and-capability-inventory)
- [06. Feature Status Matrix](#06-feature-status-matrix)
- [07. User Interface, Visual Design, and User Experience](#07-user-interface-visual-design-and-user-experience)
- [08. Animation, Motion, and Interactive Experiences](#08-animation-motion-and-interactive-experiences)
- [09. Graphics, 3D, and Visualization Systems](#09-graphics-3d-and-visualization-systems)
- [10. Functional Logic and Workflows](#10-functional-logic-and-workflows)
- [11. Data Management and Storage](#11-data-management-and-storage)
- [12. APIs, Integrations, and Public Interfaces](#12-apis-integrations-and-public-interfaces)
- [13. Core Algorithms and Technical Mechanisms](#13-core-algorithms-and-technical-mechanisms)
- [14. Assets, Content, and Resource Management](#14-assets-content-and-resource-management)
- [15. Security, Privacy, and Permissions](#15-security-privacy-and-permissions)
- [16. Performance and Resource Optimization](#16-performance-and-resource-optimization)
- [17. Platform Compatibility and Configuration](#17-platform-compatibility-and-configuration)
- [18. Build, Deployment, Packaging, and Distribution](#18-build-deployment-packaging-and-distribution)
- [19. Testing and Quality Assurance](#19-testing-and-quality-assurance)
- [20. Current Limitations, Contradictions, and Technical Debt](#20-current-limitations-contradictions-and-technical-debt)
- [21. Missing Features and Improvement Opportunities](#21-missing-features-and-improvement-opportunities)
- [22. Recommended Development Roadmap](#22-recommended-development-roadmap)
- [23. AI Agent Project Context](#23-ai-agent-project-context)
- [24. Documentation Metadata and Maintenance](#24-documentation-metadata-and-maintenance)

---

## 01. Project Overview

| Attribute | Value |
|---|---|
| **Project Name** | XakuFinance |
| **Package / Product ID** | `com.xakuprojects.xakufinance` (`xakufinance` / `xakufinance-frontend`) |
| **Version** | `1.0.0` (verified in `package.json`, `app/package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`) |
| **License** | MIT (`LICENSE`) |
| **Project Type** | **Hybrid:** Local-first native Windows desktop application (Tauri 2 + Rust + embedded SQLCipher) **plus** dual-mode web marketing/download showcase site (React 19 + Three.js + GSAP) served from the same `app/` frontend |
| **Target Users** | Individual users managing personal finances offline—especially dual-currency **USD & KHR** cash flow, budgeting, savings, and debt tracking |
| **Supported Platforms** | Windows 10 / Windows 11 (`x86_64-pc-windows-msvc`) — *macOS/Linux packaging not yet configured* |
| **Current Status** | Production v1.0.0 desktop release with active post-1.0 polish (i18n Khmer translations, 3D landing sculpture, dashboard period fixes, SEO) |
| **Implementation Maturity** | High — complete double-entry ledger, 122 registered Tauri IPC commands, 39 SQLite tables, 7 triggers, 24 frontend test suites, 7 Rust integration/property test suites, and compiled NSIS/MSI bundles |

### Purpose & Distinctiveness
XakuFinance replaces cloud-subscription personal finance apps and multi-process web servers (its superseded v0.1.0 Python/Django/PostgreSQL prototype) with a **single zero-telemetry offline desktop vault**. Every account balance, transfer, split transaction, savings earmark, and loan repayment is posted to an **immutable double-entry ledger** backed by signed 64-bit integer minor units (`i64`) and `rust_decimal`, encrypted on disk with **SQLCipher 4 (AES-256)** and unlocked via **Windows Credential Manager**.

When the exact same React frontend (`app/`) runs in a normal web browser instead of Tauri's WebView2 runtime, `isTauriRuntime()` routes `/` to a full-featured **landing and download showcase** featuring an interactive Three.js 3D financial sculpture, GSAP scroll choreography, live sample charts, and verified Windows installer checksums.

### Scope Boundaries (Explicitly Out of V1 Scope per `.AGENT.md`)
- Multi-user/multi-tenant collaboration or cloud synchronization
- Online authentication, JWT/OAuth, email verification, or SaaS billing
- Bank feed syncing or receipt OCR/uploads

---

## 02. Technology Stack

### Core Runtime & Desktop Host (`src-tauri/`)
| Technology | Version (`Cargo.toml`) | Purpose |
|---|---|---|
| **Rust** | Edition 2021 (`rust-version = "1.77"`; benches run on `rustc 1.100.0`) | Pure backend financial domain engine, IPC commands, crypto, I/O |
| **Tauri** | `2` (`@tauri-apps/cli ^2.5.0`, `@tauri-apps/api ^2.13.0`) | Native WebView2 desktop shell, IPC bridge, bundler (NSIS/MSI) |
| **Tauri Plugins** | `dialog 2`, `notification 2`, `opener 2`, `process 2`, `single-instance 2`, `window-state 2` | Native file pickers, OS toast alerts, reveal-in-Explorer, process control, single-window focus, window geometry persistence |
| **Tokio** | `1` (`rt-multi-thread`, `macros`, `sync`, `time`) | Async runtime supporting Tauri command execution |
| **Tracing** | `tracing 0.1`, `tracing-subscriber 0.3` (`env-filter`, `fmt`) | Structured local diagnostics logging |

### Database, Financial Math & Cryptography
| Technology | Version | Purpose |
|---|---|---|
| **rusqlite + SQLCipher 4** | `0.32` (`bundled-sqlcipher-vendored-openssl`, `chrono`, `serde_json`, `backup`) | Embedded AES-256 encrypted SQLite 3 database + online backup API |
| **keyring** | `3` (`features = ["windows-native"]`) | Stores 256-bit DB master key in Windows Credential Manager |
| **argon2** | `0.5` | Argon2id hashing for App Lock and key derivation for portable `.zip` backups |
| **rand / sha2 / hex** | `0.8` / `0.10` / `0.4` | CSPRNG key/salt generation, SHA-256 archive/DB verification, hex encoding |
| **rust_decimal** | `1` (`serde-with-str`) | Exact decimal FX rates, rounding (`MidpointAwayFromZero`), interest & projections |
| **chrono / chrono-tz** | `0.4` / `0.10` | IANA timezone-aware period calculations and date arithmetic |
| **uuid / serde / serde_json / thiserror** | `1` / `1` / `1` / `2` | Entity IDs, typed IPC envelopes, structured `AppError` handling |

### Import, Export & Archiving
| Technology | Version | Purpose |
|---|---|---|
| **csv** | `1` | CSV import streaming and export writing |
| **calamine** | `0.40` | Excel `.xlsx` / `.xls` import parsing |
| **rust_xlsxwriter** | `0.80` | Multi-sheet Excel `.xlsx` export generation |
| **pdf-writer** | `0.12` | Native Rust PDF report generation (Helvetica Type1 ASCII-sanitized) |
| **zip** | `2` (`deflate`, `default-features = false`) | Portable encrypted backup archive packaging (`xakufinance-backup-v1`) |

### Frontend (`app/`)
| Technology | Version (`app/package.json`) | Purpose |
|---|---|---|
| **React / React DOM** | `^19.0.0` | Component UI runtime |
| **TypeScript** | `^5.6.3` (`strict: true`) | Static typing across UI and IPC DTOs |
| **Vite** | `^6.0.0` | Dev server, bundler, Vitest host, manual chunking (`vendor-three`, `vendor-gsap`) |
| **Tailwind CSS** | `^4.0.0` (`@tailwindcss/vite`) | Utility styling mapped to CSS custom-property design tokens |
| **React Router DOM** | `^7.0.1` | Client routing (`createBrowserRouter`) with dual-mode desktop/web entry |
| **TanStack Query** | `^5.60.5` | IPC query caching, invalidation, `keepPreviousData` period transitions |
| **TanStack Virtual** | `^3.14.32` | Fixed-height (`56px`) virtualized ledger table rows |
| **Radix UI** | `dialog`, `dropdown-menu`, `label`, `select`, `tabs`, `toast` | Accessible modal, menu, tab, and form primitives |
| **React Hook Form + Zod** | `^7.53.2` + `^3.23.8` (`@hookform/resolvers ^3.9.1`) | Form state and schema validation |
| **Lucide React** | `^0.460.0` | Consistent vector icon set |
| **Motion (`motion/react`)** | `^15.0.2` | UI micro-interactions, stagger entrances, `MotionConfig reducedMotion="user"` |
| **Three.js** | `^0.187.0` | Landing hero 3D financial bar, trend arc, coin & particle sculpture |
| **GSAP + `@gsap/react`** | `^3.15.1` + `^2.1.2` | Landing hero staggered entrance and ScrollTrigger reveals |
| **@fontsource** | `inter`, `jetbrains-mono`, `plus-jakarta-sans`, `noto-sans-khmer` (`^5.3.1`) | Offline self-hosted fonts bundled into `app/dist/` |

### Dev, Testing & QA Tools
- **Vitest** `^2.1.5`, **Testing Library** (`@testing-library/react ^16.0.1`, `jest-dom ^6.6.3`), **jsdom** `^25.0.1`
- **ESLint** `^9.15.0`, `typescript-eslint ^8.75.0`, `eslint-plugin-react-hooks ^7.1.1`
- **Rust Dev-Dependencies:** `tempfile 3`, `proptest 1`, `criterion 0.5`

> **Doc Drift Note:** `README.md` mentions **Recharts** in its architecture diagram, but `app/package.json` contains **no charting library**. All 9 charts are custom SVG/React components inside `app/src/components/charts/`.

---

## 03. Architecture and System Design

XakuFinance is structured as a **modular desktop monolith** with strict separation between the React presentation layer, a thin typed Tauri IPC layer, a pure Rust financial domain engine, and an embedded SQLCipher database.

```mermaid
flowchart TB
    subgraph FE["Frontend (app/src/) — React 19 + TypeScript"]
        Entry["Router (router.tsx)<br/>isTauriRuntime() Gate"]
        Web["Landing Showcase<br/>(Three.js + GSAP + Sample Charts)"]
        Shell["AppShellLayout<br/>(Sidebar, Palette, Lock Gate, Switchers)"]
        Pages["9 Desktop Pages<br/>(Dashboard, Analytics, Accounts, Transactions,<br/>Budgets, Savings, Debts, Emergency, Settings)"]
        Charts["Custom SVG Chart Library<br/>(app/src/components/charts/)"]
        Ctx["Context Providers<br/>(I18n, Theme, Workspace, Currency, QueryClient)"]
        IPCClient["Typed IPC Bridge<br/>(app/src/lib/ipc/client.ts)"]
    end

    subgraph HOST["Tauri 2 Host & IPC (src-tauri/src/)"]
        Plugins["Plugins: single-instance, window-state,<br/>dialog, notification, opener, process"]
        Cmds["122 Registered IPC Commands<br/>(src-tauri/src/commands/*.rs)"]
        Lock["AppLockState (RwLock&lt;bool&gt;)"]
    end

    subgraph CORE["Rust Domain Engine (src-tauri/src/domain/)"]
        Ledger["ledger.rs & money.rs<br/>(i64 Minor Units + Zero-Sum Posting)"]
        Finance["accounts, transactions, transfers,<br/>categories, tags, currency, periods"]
        Planning["budgets, savings, debts,<br/>analytics, reports, insights, dashboard"]
        Ops["imports, exports, notifications, settings"]
        Backup["backup/service.rs & migration/legacy_v1.rs"]
    end

    subgraph STORE["Encrypted Storage & OS Custody"]
        DBMgr["DatabaseManager<br/>(writer Mutex + cached query_only reader)"]
        SQLCipher["SQLCipher 4 AES-256 (WAL + FULL)<br/>39 Tables · 7 Triggers · 41 Indexes"]
        Keyring["Windows Credential Manager<br/>(com.xakuprojects.xakufinance / db_master_key)"]
        FS["Local Files: Portable .zip Backups,<br/>Exports (CSV/XLSX/PDF/JSON), Logs"]
    end

    Entry -->|Browser| Web
    Entry -->|Tauri WebView2| Shell
    Shell --> Pages
    Pages --> Charts
    Pages --> Ctx
    Pages --> IPCClient
    IPCClient <-->|invoke() / AppError envelope| Cmds
    Plugins -.-> Shell
    Cmds --> Lock
    Cmds --> CORE
    Cmds --> Backup
    CORE --> DBMgr
    Backup --> DBMgr
    DBMgr <--> SQLCipher
    DBMgr -.->|256-bit key| Keyring
    Backup <--> FS
    Ops <--> FS
```

### Architectural Layers & Responsibilities
1. **Frontend Runtime Gate (`app/src/app/router.tsx`):** Checks `isTauriRuntime()` (`__TAURI_INTERNALS__` or `__TAURI__` in `window`). Browser visits to `/` serve the lazy-loaded `LandingPage`; browser visits to `/app/*` render a desktop download prompt (`DesktopEntry`). Inside Tauri, `/` redirects to `/app/dashboard`.
2. **State & Context Hierarchy (`app/src/app/providers.tsx`):**
   `MotionConfig (reducedMotion="user")` → `I18nProvider` → `QueryClientProvider` → `ThemeProvider` → `WorkspaceProvider` → `CurrencyProvider` → `RouterProvider`.
3. **Thin IPC Command Layer (`src-tauri/src/commands/*.rs`):** 20 domain command files registering **122 commands** in `src-tauri/src/lib.rs`. Commands accept typed Serde inputs, borrow `State<'_, DatabaseManager>` (and `AppLockState` where relevant), delegate immediately to `domain/`, `backup/`, `migration/`, or `security/`, and serialize `AppError` envelopes (`code`, `message`, `field`, `details`).
4. **Domain Layer (`src-tauri/src/domain/*.rs`):** All financial invariants, double-entry postings, SQL transactions, FX lookups, reconciliation, imports/exports, projections, and deterministic insights live here.
5. **Serialized Write / Cached Read DB Layer (`src-tauri/src/database/connection.rs`):**
   - `writer: Mutex<Option<Connection>>` serializes all mutations (`WAL`, `synchronous = FULL`, `foreign_keys = ON`).
   - `reader: Mutex<Option<Connection>>` caches a persistent `query_only = ON` read connection with `cache_size = -131072` (128 MB) and `temp_store = MEMORY`.
   - `replace_database_atomically()` safely closes both handles, snapshots a pre-swap recovery copy, replaces `finance.db` + removes `-wal`/`-shm`, verifies `PRAGMA cipher_version` + `quick_check` + migrations, and rolls back automatically on any error.

### Application Startup Lifecycle
1. `init_logging()` initializes `tracing-subscriber` (`xakufinance=info,warn` or `RUST_LOG`).
2. Tauri registers 6 plugins (`single-instance`, `window-state`, `dialog`, `notification`, `opener`, `process`).
3. `setup()` resolves `app_local_data_dir()` → creates directory tree (`AppPaths::from_root`) → fetches/generates 32-byte hex master key via `KeyStore::os_default()` → opens SQLCipher DB → verifies `PRAGMA cipher_version` & `quick_check` → applies embedded migrations (`v1`, `v2`).
4. If `workspace` table is empty, automatically seeds `"Personal Workspace"` (`USD`, `en-US`, `UTC`, `dark`, `week_start = 1`), default 9-widget layout, 16 system categories, 6 notification preferences, and system ledger accounts for active currencies.
5. Loads `AppLockState` from `app_settings["app_lock"]` (sets `locked = true` on boot if enabled; `false` by default).
6. Once unlocked in `AppShellLayout`, triggers `evaluateNotifications()` (pushing at most the latest unread notification to OS toast if permitted), `runScheduledBackupIfDue()`, and background `reconcileLedger()`.

---

## 04. Project Structure

```text
XakuFinance/
├── .AGENT.md                         # Agent operating rules & invariants (has legacy drift in §7)
├── .agent/                           # Context, standards, checklists, and workflow docs
├── .github/workflows/ci.yml          # GitHub Actions CI (frontend + Windows Rust/SQLCipher)
├── GLOSSARY.md                       # Financial domain terminology
├── LICENSE                           # MIT License
├── README.md                         # Public project README (has minor drift vs code)
├── package.json                      # Root scripts & @tauri-apps/cli devDependency
├── scripts/
│   ├── run.ps1                       # Unified runner: all | desktop | web | dev | test | build | help
│   ├── run.bat                       # Windows double-click wrapper forwarding flags to run.ps1
│   └── seed-demo.ps1                 # Compiles & runs src-tauri/examples/seed_demo.rs
├── tests/fixtures/
│   └── legacy_export_v1_sample.json  # Legacy 0.1.0 parity fixture (313 KB)
├── backups/                          # Gitignored local backup directory (legacy v0.1.0 JSON present)
├── docs/                             # Architecture, ADRs, accounting rules, IPC, parity, perf, guides
│   ├── PROJECT_OVERVIEW.md           # This document
│   ├── adr/                          # 0001 ledger, 0002 minor units, 0003 reversal, 0007 Tauri/SQLCipher
│   ├── architecture/                 # ACCOUNTING_RULES, ARCHITECTURE, DATABASE, DESIGN_SYSTEM, REPO, SECURITY
│   ├── specifications/               # ACCEPTANCE_CRITERIA, TESTING
│   └── *.md                          # BACKUP_AND_RESTORE, CHANGELOG, FEATURE_PARITY, IPC_SPEC, MIGRATION, etc.
├── app/                              # React 19 + TypeScript + Vite 6 frontend (165 source files)
│   ├── index.html                    # SEO metadata, OG/Twitter tags, Schema.org JSON-LD, /theme-init.js
│   ├── vite.config.ts                # Manual chunks (vendor-three, vendor-gsap), Vitest jsdom, stale /api proxy
│   ├── tsconfig.json                 # Strict TS 5.6 config with @/* -> src/* alias
│   ├── eslint.config.js              # ESLint 9 flat config + react-hooks + typescript-eslint
│   ├── public/                       # XakuFinance.{png,svg}, theme-init.js, robots.txt, sitemap.xml
│   └── src/
│       ├── main.tsx                  # Bundles @fontsource fonts & mounts AppProviders + RouterProvider
│       ├── app/                      # providers.tsx, router.tsx, app-shell-layout.tsx (1,071 lines)
│       ├── components/
│       │   ├── brand-logo.tsx        # Brand mark component
│       │   ├── money.tsx             # Dual-currency MoneyDisplay formatter
│       │   ├── theme-toggle.tsx      # [UNUSED] Legacy toggle superseded by AnimatedThemeToggler
│       │   ├── charts/               # Custom SVG chart library (9 chart components + theme + card)
│       │   └── ui/                   # 14 reusable primitives (Button, Card, DialogShell, Motion, etc.)
│       ├── features/                 # 17 domain feature modules (pages, dialogs, API clients, tests)
│       │   ├── accounts/             # Statement sheet, create/edit/archive dialogs
│       │   ├── analytics/            # Net Worth, Safe-to-Spend, Daily Allowance, Obligations, Reports, Insights
│       │   ├── backup/               # Backup API + RestoreBackupDialog
│       │   ├── budgets/              # Budgets page, list, cards, create/edit dialog
│       │   ├── categories/           # Categories & tags API + manager dialog
│       │   ├── dashboard/            # 9-widget customizable dashboard page + layout dialog
│       │   ├── debts/                # Debts page, cards, repayment/interest dialogs, projection card
│       │   ├── emergency-fund/       # Runway page, card, config dialog, projection card
│       │   ├── imports/              # Import wizard (mapping + duplicate review steps)
│       │   ├── landing/              # Web landing page, header, data, HeroThreeCanvas (Three.js)
│       │   ├── migration/            # Legacy 0.1.0 migration dialog + API
│       │   ├── notifications/        # Notification bell, drawer, API
│       │   ├── privacy/              # DataExportDialog + privacy API
│       │   ├── savings/              # Savings page, cards, contribute/create/edit/projection components
│       │   ├── settings/             # 6-tab settings page (profile, workspace, security, backup, privacy, notif)
│       │   ├── transactions/         # Virtualized register, create/edit drawer, split editor, audit drawer
│       │   └── transfers/            # TransferDialog (same & cross-currency FX) + API
│       ├── lib/                      # ipc/client, currency/workspace/theme/i18n contexts, money, format, query-keys
│       │   └── i18n/km/              # 10 populated Khmer translation dictionaries + empty misc.ts
│       ├── styles/                   # tokens.css (light/dark Obsidian & Gold vars), tailwind.css
│       └── test/setup.ts             # Vitest setup
└── src-tauri/                        # Rust + Tauri 2 backend (57 source files)
    ├── Cargo.toml / Cargo.lock       # Rust dependencies & criterion bench target
    ├── tauri.conf.json               # Window, CSP, NSIS/MSI bundling config
    ├── capabilities/default.json     # Least-privilege Tauri permissions
    ├── build.rs                      # tauri_build::build()
    ├── icons/                        # Windows .ico, macOS .icns, PNG & StoreLogo assets
    ├── migrations/
    │   ├── 0001_initial_schema.sql   # 39 tables, 35 indexes, 7 triggers, USD/KHR seed
    │   └── 0002_performance_indexes.sql # 6 covering & partial indexes for scale
    ├── benches/financial_benchmarks.rs  # Criterion micro-benchmarks
    ├── examples/
    │   ├── benchmark_suite.rs        # 1k–1M tx release benchmark suite
    │   └── seed_demo.rs              # 7-month realistic USD/KHR demo data seeder
    ├── tests/                        # 7 integration & property test files
    └── src/
        ├── main.rs                   # Windows subsystem entry -> xakufinance_lib::run()
        ├── lib.rs                    # Plugin setup, bootstrap, 122 IPC command registrations
        ├── config/paths.rs           # AppPaths directory materialization
        ├── database/                 # connection.rs (DatabaseManager), migrations.rs
        ├── errors/mod.rs             # AppError + Serialize envelope
        ├── security/                 # keystore.rs (OS keyring), applock.rs (Argon2id lock state)
        ├── backup/service.rs         # Portable/auto .zip backups, SHA-256 verify, atomic restore, pruning
        ├── migration/legacy_v1.rs    # Isolated staging importer for 0.1.0 PostgreSQL JSON exports
        ├── commands/                 # 20 thin IPC handler modules
        └── domain/                   # 20 core financial & operational domain modules
```

---

## 05. Complete Feature and Capability Inventory

### 5.1 Host, Platform & Workspace (`SYS`)

- **`SYS-01` — Tauri 2 Desktop Host & Single-Instance Management** *(Implemented)*
  - **Files:** `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
  - **Behavior:** Launches a resizable 1360×860 centered window (min 960×640) using WebView2 with `windows_subsystem = "windows"` in release builds. `tauri-plugin-single-instance` focuses/unminimizes the existing window on duplicate launches; `tauri-plugin-window-state` restores window size/position.
- **`SYS-02` — Encrypted SQLCipher 4 Storage & OS Keyring Custody** *(Implemented)*
  - **Files:** `src-tauri/src/database/connection.rs`, `src-tauri/src/security/keystore.rs`, `src-tauri/src/config/paths.rs`
  - **Behavior:** Generates/retrieves a 32-byte random hex master key via Windows Credential Manager (`com.xakuprojects.xakufinance` / `db_master_key`). Opens `data/finance.db` with `PRAGMA cipher_compatibility = 4`, refuses unencrypted SQLite fallback if `PRAGMA cipher_version` is empty, enforces `WAL`, `synchronous = FULL`, `foreign_keys = ON`, `busy_timeout = 5000`, `cache_size = -131072`, and runs `PRAGMA quick_check` on startup.
- **`SYS-03` — Automatic Workspace Bootstrap & Local Profile** *(Implemented)*
  - **Files:** `src-tauri/src/lib.rs`, `src-tauri/src/commands/system.rs`, `src-tauri/src/domain/settings.rs`, `app/src/features/settings/components/profile-section.tsx`
  - **Behavior:** First launch automatically seeds `"Personal Workspace"`, default 9-widget layout, 16 system categories, 6 notification preferences, and system ledger accounts—zero login wall. Users can update `name`, `display_name`, `reporting_currency`, `locale`, `timezone` (validated IANA via `chrono-tz`), `theme`, and `week_start` (`1..=7`).
- **`SYS-04` — Dual-Mode Desktop vs Web Entry Router** *(Implemented)*
  - **Files:** `app/src/app/router.tsx`, `app/src/lib/ipc/client.ts`
  - **Behavior:** Routes `/` to `/app/dashboard` inside Tauri and to `LandingPage` in standard browsers. Browser visitors navigating to `/app/*` see a friendly download prompt (`DesktopEntry`). Shortcut routes (`/dashboard`, `/accounts`, `/transactions`, etc.) redirect to `/app/*`. All pages are `React.lazy()`-loaded with a `RouteErrorFallback`.
- **`SYS-05` — Global App Shell, Navigation & Command Palette** *(Implemented)*
  - **Files:** `app/src/app/app-shell-layout.tsx`
  - **Behavior:** Collapsible desktop sidebar + mobile drawer across 3 nav groups (`Overview`, `Finance`, `Planning`) plus `Settings`. Sticky header hosts currency mode switcher, manual USD→KHR rate editor popover, global `Record` CTA, `Ctrl+K`/`Cmd+K` quick-jump command palette (keyboard arrow/Enter/Esc navigation), ledger integrity warning pill, manual Lock button (when enabled), `NotificationBell`, `LanguageSwitcher`, and `AnimatedThemeToggler`.
- **`SYS-06` — Health Check, Storage Diagnostics & Ledger Integrity Badge** *(Implemented)*
  - **Files:** `src-tauri/src/database/connection.rs`, `src-tauri/src/domain/settings.rs`, `app/src/features/settings/components/workspace-section.tsx`
  - **Behavior:** Exposes `health_check` (cipher version, schema version, `quick_check`, FK status, WAL, synchronous mode) and `get_storage_diagnostics` (DB/WAL byte sizes, paths, checked entries/postings, drift details). Header surfaces a `"Review ledger"` alert link if reconciliation detects any drift.

### 5.2 Multi-Currency & FX (`CUR`)

- **`CUR-01` — Configurable ISO-4217 Currencies** *(Implemented)*
  - **Files:** `src-tauri/src/domain/currency.rs`, `src-tauri/src/commands/currency.rs`, `src-tauri/migrations/0001_initial_schema.sql`
  - **Behavior:** Pre-seeds `USD` (`$`, `minor_unit = 2`) and `KHR` (`៛`, `minor_unit = 2` — *see §20 contradiction note*). Supports upserting custom 3-letter uppercase ISO currencies with `minor_unit` in `0..=4`, automatically provisioning system ledger accounts when active.
- **`CUR-02` — Persisted Historical Exchange Rates & Header Editor** *(Implemented)*
  - **Files:** `src-tauri/src/domain/currency.rs`, `app/src/app/app-shell-layout.tsx`, `app/src/features/settings/components/workspace-section.tsx`
  - **Behavior:** Stores positive exact `Decimal` rates (up to 10 decimal places) keyed by `(base_code, quote_code, effective_date, source)` where `source` is `manual | provider | transfer`. Lookups resolve direct or inverted rates on or before `as_of` and return `None` when missing (never silently falling back to `1:1`). Header popover provides quick presets (`4000`, `4050`, `4100`, `4150`) and preserves previous display rate if save fails.
- **`CUR-03` — Display Currency Switcher (`USD` / `Dual` / `KHR`)** *(Implemented)*
  - **Files:** `app/src/lib/currency-context.tsx`, `app/src/components/money.tsx`
  - **Behavior:** Persists user display mode (`xaku_currency_mode`) and cached FX rate (`xaku_usd_khr_rate`) in `localStorage`, synced on mount from `list_exchange_rates`. Updates `MoneyDisplay`, KPI cards, charts, and landing demo live.
- **`CUR-04` — Exact Integer Minor-Unit Monetary Engine** *(Implemented)*
  - **Files:** `src-tauri/src/domain/money.rs`, `app/src/lib/money.ts`
  - **Behavior:** Rust represents amounts as `i64` minor units (capped at `±10^15`). `parse_money` rejects scientific notation, currency symbols, excess decimal places, and overflows without silent rounding. `convert_money` uses `rust_decimal` with `RoundingStrategy::MidpointAwayFromZero` (`ROUND_HALF_UP`). Checked add/sub guard against integer overflow.

### 5.3 Double-Entry Ledger Core (`LED`)

- **`LED-01` — Chart of System & Entity Ledger Accounts** *(Implemented)*
  - **Files:** `src-tauri/src/domain/ledger.rs`
  - **Behavior:** Automatically provisions per-currency system accounts (`equity:opening_balance:{C}`, `equity:adjustment:{C}`, `fx_clearing:{C}`, `fx_gain_loss:{C}`), per-account asset/liability ledger accounts, per-category income/expense ledger accounts (`{kind}:{cat_id}:{C}`), and per-liability ledger accounts.
- **`LED-02` — Zero-Sum Journal Posting & DB Immutability Triggers** *(Implemented)*
  - **Files:** `src-tauri/src/domain/ledger.rs`, `src-tauri/migrations/0001_initial_schema.sql`
  - **Behavior:** `post_entry()` validates non-empty postings, non-zero amounts, currency match against `ledger_account`, and `SUM(amount_minor) == 0` per currency when `status = 'posted'`. SQLite enforces immutability via 7 triggers blocking deletion/mutation of posted/reversed `journal_entry` rows (except reversal linkage), `posting` rows, and `txn_transaction_audit` rows, plus `trg_assert_posting_currency`. *(Note: zero-sum validation is in Rust, not a DB trigger.)*
- **`LED-03` — Reversal-Based Mutation & Monotonic `ledger_seq`** *(Implemented)*
  - **Files:** `src-tauri/src/domain/ledger.rs`
  - **Behavior:** Every posted entry atomically increments `workspace.ledger_seq`. Edits and archives call `reverse_entry()`, which posts an exact negated reversal entry and marks the original entry `reversed` with `reversed_by_entry_id`.
- **`LED-04` — Full Ledger Reconciliation Audit** *(Implemented)*
  - **Files:** `src-tauri/src/domain/ledger.rs`, `src-tauri/src/commands/transactions.rs`
  - **Behavior:** `reconcile_ledger()` executes 5 invariant checks: (1) zero-sum per entry & currency, (2) posting currency matches ledger account currency, (3) reversed entries net to zero with their reversals, (4) split sums equal parent `amount_minor`, and (5) completed non-archived transactions link to a `posted` entry while pending/cancelled/archived ones do not.

### 5.4 Accounts & Opening Balances (`ACC`)

- **`ACC-01` — Multi-Type Account Management** *(Implemented)*
  - **Files:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/create-account-dialog.tsx`, `account-actions-dialogs.tsx`
  - **Behavior:** Supports 7 account types (`checking`, `savings`, `cash`, `ewallet`, `credit_card`, `investment`, `other`), `nature` (`asset` | `liability`), `is_spendable` (forced `0` for `savings` by DB `CHECK`), `allows_negative_balance`, `display_order`, and `opened_on`. Unique active name constraint enforced case-insensitively.
- **`ACC-02` — Ledger-Derived Balances (Zero N+1)** *(Implemented)*
  - **Files:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/statement-sheet.tsx`
  - **Behavior:** No writable `balance` column exists anywhere in the schema. `list_accounts()` computes balances in batches from `posting`, using an index-only fast path when no `pending`/`cancelled` entries exist.
- **`ACC-03` — Opening Balances (Liability Sign-Correct)** *(Implemented)*
  - **Files:** `src-tauri/src/domain/accounts.rs`
  - **Behavior:** Single opening balance per account (`UNIQUE(account_id)` on `opening_balance`). Liability accounts (e.g., credit cards) credit (`-`) the liability account for positive opening balances owed so liabilities reconcile correctly.
- **`ACC-04` — Account Archiving, Restoration & Statement Sheet** *(Implemented)*
  - **Files:** `app/src/features/accounts/components/archive-account-dialog.tsx`, `statement-sheet.tsx`
  - **Behavior:** Soft-archives accounts with optional `archive_reason` and timestamp while preserving ledger history; supports restoring archived accounts.

### 5.5 Transactions, Splits & Audit (`TXN`)

- **`TXN-01` — Keyset-Paginated Virtualized Transaction Register** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/transactions-table.tsx`, `transactions-page.tsx`
  - **Behavior:** Backend uses keyset cursor pagination on `(occurred_on DESC, created_at DESC, id)` with batched split/tag hydration (zero N+1). Frontend renders rows via `@tanstack/react-virtual` (`56px` row height, `overscan: 10`, `ResizeObserver`) inside a `max-h-[620px]` scroll container.
- **`TXN-02` — Multi-Filter Search & Deferred Input** *(Implemented)*
  - **Files:** `app/src/features/transactions/pages/transactions-page.tsx`, `src-tauri/src/domain/transactions.rs`
  - **Behavior:** Filters by `account_id`, `category_id`, `status`, date range (`from`/`to` with validation), `include_archived`, and free-text query `q` using React's `useDeferredValue`. Includes direct CSV export honoring active register filters (looping all pages internally).
- **`TXN-03` — Income/Expense Creation & Editing with Optimistic Locking** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/create-transaction-drawer.tsx`
  - **Behavior:** Validates `version` on update (rejecting stale edits), blocks editing archived or non-income/expense transactions directly, supports `merchant`, `notes`, `necessity` (`essential`, `important`, `lifestyle`, `unplanned`), and tags. Also exposes `create_transaction_in_tx()` for atomic batch importers.
- **`TXN-04` — Multi-Category Transaction Splits** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/split-editor.tsx`
  - **Behavior:** Enforces `CHECK (is_split = 0 OR category_id IS NULL)` and validates that `SUM(splits.amount_minor) == parent.amount_minor` in the same currency on create and edit.
- **`TXN-05` — Append-Only Audit Trail & History Drawer** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/transaction-audit-drawer.tsx`
  - **Behavior:** Every edit records `revision`, `reason`, `changed_fields`, `before_json`, `after_json`, and timestamp in `txn_transaction_audit`, protected from edits/deletes by SQLite triggers.
- **`TXN-06` — Status Semantics & Reversal Archive/Restore** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transactions.rs`
  - **Behavior:** Only `completed` non-archived transactions post to the ledger; `pending` and `cancelled` never alter balances. Archiving reverses the linked journal entry; restoring re-posts when `completed`.

### 5.6 Internal Transfers & FX Spread (`TRF`)

- **`TRF-01` — Same-Currency Atomic Transfers** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transfers.rs`, `app/src/features/transfers/components/transfer-dialog.tsx`
  - **Behavior:** Moves money between two distinct accounts (`CHECK (source_account_id <> destination_account_id)`), enforces `allows_negative_balance`, supports optional `transfer_fee_minor` mapped to an expense category, and posts balanced non-income/expense principal entries.
- **`TRF-02` — Cross-Currency FX Transfers, Spread Fees & Gains** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transfers.rs`
  - **Behavior:** Routes cross-currency legs through `fx_clearing:{C}` per currency, records effective `rate` & optional `reference_rate`, persists transfer FX rates, and explicitly posts `conversion_fee_minor` (expense) or FX gain/loss rather than losing rounding residuals.
- **`TRF-03` — Transfer Archival via Reversal** *(Implemented)*
  - **Files:** `src-tauri/src/domain/transfers.rs`
  - **Behavior:** Resolves `transfer.id` → linked `transaction_id` and reverses the associated journal entry atomically.

### 5.7 Categories, Tags & Necessity (`CAT`)

- **`CAT-01` — Hierarchical Categories & Atomic Reassignment Archive** *(Implemented)*
  - **Files:** `src-tauri/src/domain/categories.rs`, `app/src/features/categories/components/category-tag-manager-dialog.tsx`
  - **Behavior:** Income/expense tree (`parent_id`), `icon`, `color`, `is_system`, `sort_order`. Unique index on `(kind, lower(name), COALESCE(parent_id, ''))`. Archiving supports reassigning existing transactions, splits, and **ledger category postings** atomically to a replacement category.
- **`CAT-02` — Custom Tags CRUD** *(Implemented)*
  - **Files:** `src-tauri/src/domain/tags.rs`
  - **Behavior:** Case-insensitive unique tag names with optional color and `is_system` flag. `delete_tag()` protects referenced tags.
- **`CAT-03` — Necessity Classification & Tag Analytics** *(Implemented)*
  - **Files:** `src-tauri/src/domain/tags.rs`, `app/src/features/analytics/components/spending-by-tag-card.tsx`
  - **Behavior:** Computes spending breakdown by tag and by necessity (`essential`, `important`, `lifestyle`, `unplanned`), defaulting to `workspace.reporting_currency_code`, converting foreign amounts via recorded FX rates, and isolating unconverted currencies.

### 5.8 Dashboard & Custom Charts (`DSH`)

- **`DSH-01` — Single-Round-Trip 9-Widget Dashboard** *(Implemented)*
  - **Files:** `src-tauri/src/domain/dashboard.rs`, `app/src/features/dashboard/pages/dashboard-page.tsx`
  - **Behavior:** Assembles 9 widgets in one IPC call (`get_dashboard`): `total_balance`, `net_worth`, `safe_to_spend`, `daily_allowance`, `cash_flow`, `budget_overview`, `savings_progress`, `recent_transactions` (strictly excluding archived rows), and `spending_by_category`. Includes first-account onboarding CTA when empty.
- **`DSH-02` — Dashboard Period Switcher** *(Implemented)*
  - **Files:** `app/src/features/dashboard/pages/dashboard-page.tsx`, `src-tauri/src/domain/dashboard.rs`
  - **Behavior:** Switches smoothly (`keepPreviousData`) between `current`, `current_month`, `last_30_days`, `last_90_days`, and `ytd`, plus Cash Flow sub-views (`forecast`, `trend`, `breakdown`).
- **`DSH-03` — Customizable Widget Layout Persistence** *(Implemented)*
  - **Files:** `app/src/features/dashboard/components/dashboard-layout-dialog.tsx`, `src-tauri/src/domain/dashboard.rs`
  - **Behavior:** Toggle widget visibility and reorder via Up/Down controls, saved to `dashboard_layout` JSON table with monotonic `version` and one-click reset to defaults.
- **`DSH-04` — Custom Zero-Dependency SVG Chart Library** *(Implemented)*
  - **Files:** `app/src/components/charts/*.tsx`
  - **Behavior:** 9 interactive SVG chart components (`CashFlowForecastChart`, `DivergingBarChart`, `FinancialDonutChart`, `GroupedBarChart`, `KpiSparkline`, `FinancialLineAreaChart`, `RankedHorizontalBarChart`, `StackedComparisonBar`, `WaterfallChart`) plus `ChartCard` shell and deuteranopia-conscious theme tokens (`chart-theme.ts`).

### 5.9 Budgets & Financial Periods (`BUD`)

- **`BUD-01` — Calendar & Custom Financial Periods** *(Implemented)*
  - **Files:** `src-tauri/src/domain/periods.rs`, `src-tauri/src/domain/budgets.rs`
  - **Behavior:** Resolves `calendar_month`, `calendar_week` (respecting `week_start`), `calendar_year`, and `custom` inclusive bounds in the workspace's IANA timezone, handling leap years cleanly.
- **`BUD-02` — Category-Tree Budgets & Threshold Alerts** *(Implemented)*
  - **Files:** `src-tauri/src/domain/budgets.rs`, `app/src/features/budgets/pages/budgets-page.tsx`, `budget-card.tsx`, `create-budget-dialog.tsx`
  - **Behavior:** Tracks spending across a category **and all descendant subcategories** (both standard and split transactions). Evaluates `warn_at_percent` (default `80.00%`) and `alert_at_percent` (default `100.00%`), plus `is_flexible` flag.
- **`BUD-03` — Positive-Only Rollover & Period Closing** *(Implemented)*
  - **Files:** `src-tauri/src/domain/budgets.rs`
  - **Behavior:** `close_budget_period()` closes elapsed periods, carries forward only positive unspent remainders (`rollover_out_minor >= 0`) capped by optional `rollover_cap_minor`, records `budget_rollover` lineage, and avoids carrying forward deficits.
- **`BUD-04` — Single-Currency Budget Overview** *(Implemented)*
  - **Files:** `src-tauri/src/domain/budgets.rs`, `app/src/features/budgets/components/budget-list.tsx`
  - **Behavior:** Aggregates active budgets strictly per currency without mixing `USD` and `KHR` minor units.

### 5.10 Savings Goals & Earmarks (`SAV`)

- **`SAV-01` — Linked-Account & Virtual Earmark Goals** *(Implemented)*
  - **Files:** `src-tauri/src/domain/savings.rs`, `app/src/features/savings/pages/savings-page.tsx`
  - **Behavior:** Supports two strategies: `linked_account` (tracks linked account balance) and `earmark` (virtual allocation inside spendable accounts). DB `CHECK` enforces `linked_account_id IS NOT NULL` for `linked_account`. Statuses: `active`, `achieved`, `paused`, `archived`.
- **`SAV-02` — Unallocated Capacity Cap & Contribution Ledger** *(Implemented)*
  - **Files:** `src-tauri/src/domain/savings.rs`, `app/src/features/savings/components/contribute-dialog.tsx`
  - **Behavior:** `account_unallocated_capacity()` computes `balance - pending_outflows - SUM(allocated_minor)`, preventing goals from double-counting or over-allocating cash. Records `transfer_in`, `earmark`, `adjustment`, and negative `withdrawal` entries.
- **`SAV-03` — Savings Projections & Archive/Restore** *(Implemented)*
  - **Files:** `src-tauri/src/domain/savings.rs`, `app/src/features/savings/components/goal-projection-card.tsx`
  - **Behavior:** Calculates required monthly/daily pacing toward `target_date` and supports soft archive/restore.

### 5.11 Debts & Liabilities (`DBT`)

- **`DBT-01` — Liability Accounts & Dedicated Ledger Provisioning** *(Implemented)*
  - **Files:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/pages/debts-page.tsx`
  - **Behavior:** Tracks `personal_loan`, `student_loan`, `credit_card`, `mortgage`, `family_loan`, and `other`. Supports `none`, `simple`, and `compound` interest types, `due_day` (`1..=31`), `next_due_date`, lender metadata, and dedicated unique `ledger_account_id`.
- **`DBT-02` — Principal / Interest / Fee Split Repayments** *(Implemented)*
  - **Files:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/repayment-dialog.tsx`
  - **Behavior:** Posts balanced journal entries reducing liability principal (non-expense) while routing interest and fees to `"Interest"` and `"Bank Fees"` expense categories so Reports reconcile directly with ledger postings.
- **`DBT-03` — Accrued Interest Recording** *(Implemented)*
  - **Files:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/debt-actions-dialogs.tsx`
  - **Behavior:** Logs periodic accrued interest (`debt_interest_record`) with optional posted transaction linkage.
- **`DBT-04` — Deterministic Amortization Projections** *(Implemented)*
  - **Files:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/debt-projection-card.tsx`
  - **Behavior:** Computes monthly payoff timelines using `rust_decimal` supporting `none`, `simple`, and `compound` interest models (capped at 600 months).

### 5.12 Financial Intelligence, Reports & Insights (`ANL`)

- **`ANL-01` — Net Worth Valuation & Snapshot Caching** *(Implemented)*
  - **Files:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/net-worth-card.tsx`, `net-worth-chart.tsx`
  - **Behavior:** Caches snapshots in `net_worth_snapshot` keyed by `(as_of_date, reporting_currency_code)`. Short-circuits recomputation before touching `posting` when `(ledger_seq, rate_set_hash)` matches. Historical series isolates FX movement in `fx_effect_minor` and never falls back silently to `1:1`.
- **`ANL-02` — Safe-to-Spend Liquidity Calculator** *(Implemented)*
  - **Files:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/safe-to-spend-card.tsx`
  - **Behavior:** Starts from spendable asset balances and deducts pending outflows, active savings earmarks, and reserved upcoming recurring obligations (excluding non-spendable/archived accounts and explaining every included/excluded account).
- **`ANL-03` — Daily Spending Allowance** *(Implemented)*
  - **Files:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/daily-allowance-card.tsx`
  - **Behavior:** Divides remaining budget/discretionary capacity by inclusive `days_remaining` in the workspace timezone.
- **`ANL-04` — Recurring Obligations Management & `auto_post` Flag** *(Partial)*
  - **Files:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/recurring-obligations-panel.tsx`
  - **Behavior:** Full CRUD for `bill`, `subscription`, `reserved`, and `savings_plan` items across `weekly`, `monthly`, `quarterly`, `yearly`, and `one_off` cadences; feeds Safe-to-Spend reserves and due-date notifications.
  - **Gap:** The `auto_post` boolean is stored in SQLite and passed by `analytics-api.ts`, but **no backend scheduler or launch hook actually auto-posts transactions** when `auto_post = true`.
- **`ANL-05` — Emergency Fund Runway Planner** *(Implemented)*
  - **Files:** `src-tauri/src/domain/analytics.rs`, `app/src/features/emergency-fund/pages/emergency-fund-page.tsx`
  - **Behavior:** Tracks target months (default 6), optional designated account/goal, and optional monthly expense override; computes funded percentage, months covered, and target-date projection.
- **`ANL-06` — Reconciled Financial Reports** *(Partial)*
  - **Files:** `src-tauri/src/domain/reports.rs`, `src-tauri/src/commands/reports.rs`, `app/src/features/analytics/components/reports-view.tsx`, `analytics-api.ts`
  - **Behavior:** Backend implements **8 reconciled report endpoints** (`income`, `expense`, `category`, `cash_flow`, `trends`, `budget`, `savings`, `debt`), cross-checking ledger postings against transaction/fee/interest totals.
  - **Gap:** `ReportsView` only exposes **6 tabs** (`income_expense`, `cashflow`, `category`, `budgets`, `savings`, `debts`). `fetchExpenseReport` (`get_expense_report`) and `fetchTrendsReport` (`get_trends_report`) exist in Rust and `analytics-api.ts` but are **not wired into any UI view**.
- **`ANL-07` — Deterministic Offline Smart Insights Engine** *(Implemented)*
  - **Files:** `src-tauri/src/domain/insights.rs`, `app/src/features/analytics/components/smart-insights-panel.tsx`
  - **Behavior:** 100% local rule engine executing 7 checks: (1) trailing 30-day category spending spikes (`> +25%` vs prior 3-month average), (2) budget overrun/warning pace, (3) active savings goals due within 30 days, (4) highest-APR active debt optimization prompt, (5) emergency fund coverage below 100%, (6) missing FX rate warning for multi-currency accounts, and (7) live ledger reconciliation alerts.

### 5.13 Notifications & Reminders (`NTF`)

- **`NTF-01` — Rule-Based Evaluator & Deduplication** *(Implemented)*
  - **Files:** `src-tauri/src/domain/notifications.rs`
  - **Behavior:** Evaluates budget thresholds (`over_budget`, `warning`, `alert`), upcoming/past-due recurring obligations (`today + 3 days`), and savings milestones (`50%`, `100%`). Uses `UNIQUE` `dedupe_key` to prevent duplicate alerts.
- **`NTF-02` — In-App Notification Bell & Drawer** *(Implemented)*
  - **Files:** `app/src/features/notifications/components/notification-bell.tsx`, `notification-drawer.tsx`
  - **Behavior:** Shows unread badge count, filterable list, mark-read, and mark-all-read actions.
- **`NTF-03` — Native OS Desktop Push & Quiet Hours** *(Implemented)*
  - **Files:** `src-tauri/src/domain/notifications.rs`, `app/src/app/app-shell-layout.tsx`
  - **Behavior:** Evaluates 24h `HH:MM` quiet hours (including midnight-spanning ranges like `22:00` → `07:00`) and logs delivery status (`sent` | `suppressed`). On app launch, frontend requests permission via `@tauri-apps/plugin-notification` and dispatches the latest unread item.
- **`NTF-04` — Notification Preferences & Locked Security Category** *(Implemented)*
  - **Files:** `app/src/features/settings/components/notifications-section.tsx`, `src-tauri/src/domain/notifications.rs`
  - **Behavior:** Per-category toggles for `in_app` and `desktop_push`, quiet hours, threshold %, and digest mode. DB `CHECK` keeps `security` category `in_app = 1` and `locked = 1`.

### 5.14 Import, Export & Migration (`IO`)

- **`IO-01` — CSV / XLSX / XLS Preview & Column Mapping** *(Implemented)*
  - **Files:** `src-tauri/src/domain/imports.rs`, `app/src/features/imports/components/import-wizard-dialog.tsx`, `column-mapping-step.tsx`
  - **Behavior:** Uses `csv` and `calamine` to parse headers, sample rows, total row count, and heuristic `suggested_mapping` (`date`, `amount`, `title`, optional `category` & `notes`). Handles Excel serial dates and trims float `.0` noise.
- **`IO-02` — Import Staging, Amount Normalization & Duplicate Review** *(Implemented)*
  - **Files:** `src-tauri/src/domain/imports.rs`, `app/src/features/imports/components/duplicate-review-step.tsx`
  - **Behavior:** Normalizes `$`, `៛`, currency codes, commas, spaces, and accounting negatives `(12.34)` before exact `parse_money`. Computes fingerprints and flags `duplicate_exact` / `duplicate_potential` candidates scoped strictly to `job_id`.
- **`IO-03` — Atomic Batch Import Commit & Cancel** *(Implemented)*
  - **Files:** `src-tauri/src/domain/imports.rs`
  - **Behavior:** Commits valid & approved rows inside a single SQLite transaction reusing `create_transaction_in_tx()`, so partial imports cannot corrupt the ledger.
- **`IO-04` — Formula-Safe Multi-Format Export (`CSV` / `XLSX` / `PDF` / `JSON`)** *(Implemented)*
  - **Files:** `src-tauri/src/domain/exports.rs`, `app/src/features/privacy/components/data-export-dialog.tsx`
  - **Behavior:** Supports scopes `all`, `transactions`, `accounts`, `budgets`, and `reports`. Honors active transaction register filters across all keyset pages. Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`), sanitizes Unicode (`៛`, `€`, `£`, dashes) for PDF Helvetica Type1 fonts, uses atomic `.tmp` → rename writes, and logs history in `export_job`.
- **`IO-05` — Legacy v0.1.0 PostgreSQL JSON Migration** *(Implemented)*
  - **Files:** `src-tauri/src/migration/legacy_v1.rs`, `app/src/features/migration/components/legacy-migration-dialog.tsx`
  - **Behavior:** Parses `xakufinance-legacy-export-v1` (schema v1), loads into an isolated encrypted SQLCipher staging DB (`PRAGMA foreign_keys = OFF` during load for cyclic refs), runs `backfill_legacy_debt_journal_links()`, re-enables FKs, verifies `foreign_key_check`, ledger zero-sum, counts, and per-account balance checksums, takes a recovery backup, and swaps atomically.

### 5.15 Security, Privacy & Backups (`SEC`)

- **`SEC-01` — Optional Argon2id App Lock (UI Screen Lock)** *(Partial)*
  - **Files:** `src-tauri/src/security/applock.rs`, `app/src/features/settings/components/security-section.tsx`, `app/src/app/app-shell-layout.tsx`
  - **Behavior:** Disabled by default. Supports numeric PIN (`>= 4` digits) or password (`>= 6` chars) hashed with Argon2id (salted PHC format) stored in `app_settings["app_lock"]`. Locks on boot and manually via header Lock button. Requires current secret to change/disable.
  - **Gap:** Enforced at the UI shell level only (see `SEC-02` & `SEC-03`).
- **`SEC-02` — App Lock Idle Auto-Lock Timeout** *(Placeholder)*
  - **Files:** `src-tauri/src/security/applock.rs`, `app/src/features/settings/components/security-section.tsx`
  - **Gap:** `auto_lock_minutes` (default `15`) is stored and editable in Settings UI, but **no idle timer or pointer/keyboard activity monitor** triggers `lock_app_now()`.
- **`SEC-03` — IPC-Layer App Lock Gate** *(Placeholder)*
  - **Files:** `src-tauri/src/errors/mod.rs`, `src-tauri/src/commands/*.rs`
  - **Gap:** `AppError::Locked` (`"APP_LOCKED"`) is defined, but financial read/write IPC commands do **not** verify `!app_lock.is_locked()`.
- **`SEC-04` — Portable Argon2id `.zip` Backups & Atomic Restore** *(Implemented)*
  - **Files:** `src-tauri/src/backup/service.rs`, `app/src/features/settings/components/backup-section.tsx`, `app/src/features/backup/components/restore-backup-dialog.tsx`
  - **Behavior:** Creates verified `xakufinance-backup-v1` `.zip` archives using SQLite's online backup API, converts staged copy to `DELETE` journal mode, optionally rekeys with Argon2id (`m=19456`, `t=2`, `p=1`, 16-byte random salt) for cross-machine portability (required `>= 8` chars for manual backups), writes SHA-256 `manifest.json`, and re-verifies post-write before recording. Restore validates SHA-256, `quick_check`, FKs, ledger balance, runs migrations if needed, takes a `pre_restore` safety backup, rekeys back to local keyring key, and swaps atomically.
- **`SEC-05` — Scheduled Automatic Backups & Retention Pruning** *(Implemented)*
  - **Files:** `src-tauri/src/backup/service.rs`
  - **Behavior:** Runs `daily` (default), `weekly`, or `monthly` automatic backups on app launch when due (`last_auto_backup_at`). `prune_automatic_backups()` keeps `1..=100` (default `10`) automatic/exit snapshots while never deleting `manual` or recovery backups.
- **`SEC-06` — Backup-on-Exit Hook** *(Placeholder)*
  - **Files:** `src-tauri/src/backup/service.rs`, `app/src/features/settings/components/backup-section.tsx`, `src-tauri/src/lib.rs`
  - **Gap:** `backup_on_exit` toggle is persisted in `app_settings` and exposed in UI, but **no Tauri `on_window_event(CloseRequested)` handler** executes a backup when exiting.
- **`SEC-07` — Safe Local Workspace Reset** *(Implemented)*
  - **Files:** `src-tauri/src/domain/settings.rs`, `app/src/features/settings/components/privacy-section.tsx`
  - **Behavior:** Requires exact confirmation phrase `"RESET"`. Temporarily drops the 3 `BEFORE DELETE` immutability triggers inside a transaction, clears 38 user data tables (preserving `_schema_migrations` and `ref_currency`), recreates the exact triggers, and verifies `pragma_foreign_key_check`.

### 5.16 Visual Design, Theme, i18n & Motion (`UX`)

- **`UX-01` — Obsidian & Gold / Warm Alabaster Design System** *(Implemented)*
  - **Files:** `app/src/styles/tokens.css`, `app/src/styles/tailwind.css`, `app/src/components/ui/*.tsx`
  - **Behavior:** Dark-first Obsidian (`#0B0E11`) & Gold (`#F0B90B`) palette with full Warm Alabaster (`#F6F4EF`) & Brass (`#8A6508`, WCAG AA on light surfaces) light mode, 4px spacing scale, 6–12px radii, tabular monospace figures, and 14 reusable accessible UI primitives.
- **`UX-02` — Theme Switching with Circular View Transition** *(Implemented)*
  - **Files:** `app/src/lib/theme-context.tsx`, `app/src/components/ui/animated-theme-toggler.tsx`, `app/public/theme-init.js`
  - **Behavior:** Supports `light`, `dark`, and `system` modes with zero-FOUC pre-paint initialization (`/theme-init.js`). Uses the View Transitions API (`520ms`, `cubic-bezier(0.4, 0, 0.2, 1)`) expanding a radial `clip-path` from the toggle button center, canceling cleanly on rapid clicks and skipping under `prefers-reduced-motion`.
- **`UX-03` — English & Khmer (`km`) Localization** *(Implemented)*
  - **Files:** `app/src/lib/i18n/i18n-context.tsx`, `app/src/lib/i18n/km/*.ts`, `app/src/components/ui/language-switcher.tsx`, `app/src/styles/tokens.css`
  - **Behavior:** `t(englishKey, vars?)` runtime translation with `{var}` interpolation and English passthrough fallback, persisted in `localStorage["xaku-language"]` and applied to `<html lang="km">`, which swaps display/sans fonts to bundled `Noto Sans Khmer`. 10 of 11 dictionary modules are populated (`shell`, `ui`, `landing`, `dashboard`, `analytics`, `accounts`, `transactions`, `planning`, `debts`, `settings`); `misc.ts` is currently empty.
- **`UX-04` — Motion Primitives & Reduced-Motion Support** *(Implemented)*
  - **Files:** `app/src/components/ui/motion-primitives.tsx`, `app/src/app/providers.tsx`, `app/src/styles/tailwind.css`
  - **Behavior:** Provides `MotionStagger`, `MotionStaggerItem`, `MotionCard`, and `PageFadeIn` using `UI_EASE_OUT = [0.23, 1, 0.32, 1]`. Global `<MotionConfig reducedMotion="user">`, `useReducedMotion()`, GSAP `matchMedia`, and CSS `@media (prefers-reduced-motion: reduce)` disable/skip animations respectfully.
- **`UX-05` — Offline Self-Hosted Fonts & Brand Assets** *(Implemented)*
  - **Files:** `app/src/main.tsx`, `app/public/XakuFinance.{png,svg}`, `app/src/components/brand-logo.tsx`
  - **Behavior:** Bundles Latin weights for `Inter` (400–700), `JetBrains Mono` (400–600), `Plus Jakarta Sans` (500–800), and Khmer weights for `Noto Sans Khmer` (400–700) directly inside the Vite build—zero external font CDNs.

### 5.17 Public Web Landing Page & Distribution (`WEB`)

- **`WEB-01` — Product Landing & Verified Download Page** *(Implemented)*
  - **Files:** `app/src/features/landing/landing-page.tsx`, `landing-header.tsx`, `landing-data.ts`
  - **Behavior:** Served at `/`, `/download`, and `/landing` in browsers. Displays story contrasts, 4 interactive capability panels (`ledger`, `currency`, `planning`, `backups`), security guarantees, NSIS (`.exe`) vs MSI (`.msi`) installer selector with GitHub Releases links and click-to-copy SHA-256 checksums.
- **`WEB-02` — Three.js 3D Hero Financial Sculpture** *(Implemented)*
  - **Files:** `app/src/features/landing/components/hero-three-canvas.tsx`
  - **Behavior:** Ambient WebGL scene rendering 6 ascending growth bars with glowing edges, a smooth `CatmullRomCurve3` golden trend tube, a levitating minted coin with hexagonal emblems, wireframe grid axes, and 140 rising golden particles. Reacts smoothly to pointer parallax and live dark/light theme changes, adapts layout below `768px`, checks WebGL availability safely, renders a static frame for `prefers-reduced-motion`, and disposes all geometries/materials/renderer on unmount.
- **`WEB-03` — GSAP & ScrollTrigger Choreography** *(Implemented)*
  - **Files:** `app/src/features/landing/landing-page.tsx`
  - **Behavior:** Uses `useGSAP` scoped to container with `gsap.matchMedia()` respecting reduced motion: choreographed `.hero-stagger` entrance (`y: 22`, `0.72s`, `stagger: 0.08`, `power3.out`) and one-shot `.scroll-reveal` section animations (`top 86%`).
- **`WEB-04` — Interactive Landing Charts & Currency Demo** *(Implemented)*
  - **Files:** `app/src/features/landing/landing-page.tsx`
  - **Behavior:** Renders live `KpiSparkline`, `FinancialLineAreaChart`, `CashFlowForecastChart`, `FinancialDonutChart` (interactive category highlight), and `WaterfallChart` driven by illustrative sample data with a working `USD` / `Dual` / `KHR` switcher (`SAMPLE_FX_RATE = 4100`).
- **`WEB-05` — SEO Metadata, Open Graph, JSON-LD & Crawl Files** *(Implemented)*
  - **Files:** `app/index.html`, `app/public/robots.txt`, `app/public/sitemap.xml`
  - **Behavior:** Includes canonical URL (`https://xakufinance.com/`), Open Graph & Twitter Cards, Schema.org `SoftwareApplication` JSON-LD (v1.0.0, price `$0`, GitHub download link), `robots.txt`, and `sitemap.xml`.

### 5.18 Developer Tooling & Automation (`DEV`)

- **`DEV-01` — Unified PowerShell Runner & Batch Wrapper** *(Implemented)*
  - **Files:** `scripts/run.ps1`, `scripts/run.bat`
  - **Behavior:** Single entrypoint supporting `all` (default: desktop + web), `desktop`, `web`, `dev`, `test` (6 gates: `typecheck`, `vitest`, `vite build`, `cargo fmt`, `clippy -D warnings`, `cargo test`), `build`, and `help`. Auto-discovers Perl (`C:\xampp\perl\bin` or `C:\Strawberry\perl\bin`) and sets `OPENSSL_NO_ASM=1`.
- **`DEV-02` — Standalone Demo Data Seeder** *(Implemented)*
  - **Files:** `scripts/seed-demo.ps1`, `src-tauri/examples/seed_demo.rs`
  - **Behavior:** Stops any running instance, saves a recovery backup if data exists, resets the local vault, seeds 7 months of realistic USD/KHR transactions, budgets, goals, loans, recurring obligations, and net worth snapshots, then reconciles the ledger.
- **`DEV-03` — Criterion & Scale Benchmark Suite** *(Implemented)*
  - **Files:** `src-tauri/benches/financial_benchmarks.rs`, `src-tauri/examples/benchmark_suite.rs`
  - **Behavior:** Measures cold startup, DB open, seeding throughput (`1k`–`1M` tx), query latencies, and 1,000-row CSV import inside disposable encrypted SQLCipher temp directories.
- **`DEV-04` — GitHub Actions CI Workflow** *(Partial)*
  - **Files:** `.github/workflows/ci.yml`
  - **Behavior:** Runs two jobs: `frontend` (`ubuntu-latest`: `typecheck`, `test`, `build`) and `rust-desktop` (`windows-latest`: frontend dist build, Strawberry Perl, `cargo fmt`, `clippy -D warnings`, `cargo test`).
  - **Gap:** Triggers only on `[master, main, refactor/desktop-v1]` (omits active branch `develop`), skips ESLint, and the automated release workflow was removed in commit `2b1377e`.

---

## 06. Feature Status Matrix

Status definitions: **Implemented** (connected to execution flow in code), **Partial** (exists but incomplete), **Placeholder** (config/UI/type exists without functional wiring), **Unverified** (insufficient evidence). Runtime execution verification performed in this analysis is noted in §19.

| ID | Category | Feature | Status | Implementation Reference | Notes |
|---|---|---|---|---|---|
| `SYS-01` | Host | Tauri 2 Desktop Host & Single-Instance | Implemented | `src-tauri/src/lib.rs`, `tauri.conf.json` | 6 plugins; min 960×640 |
| `SYS-02` | Host | SQLCipher 4 Storage & OS Keyring | Implemented | `src-tauri/src/database/connection.rs`, `keystore.rs` | `windows-native` keyring only |
| `SYS-03` | Host | Workspace Bootstrap & Local Profile | Implemented | `src-tauri/src/commands/system.rs`, `settings.rs` | Zero-auth first-run seed |
| `SYS-04` | Host | Dual-Mode Desktop vs Web Router | Implemented | `app/src/app/router.tsx` | `isTauriRuntime()` gate |
| `SYS-05` | Host | App Shell, Nav & Command Palette | Implemented | `app/src/app/app-shell-layout.tsx` | `Ctrl+K` / `Cmd+K` jump |
| `SYS-06` | Host | Health Check & Storage Diagnostics | Implemented | `connection.rs`, `settings.rs` | Header drift alert link |
| `CUR-01` | Currency | Configurable ISO Currencies | Implemented | `src-tauri/src/domain/currency.rs` | KHR seeded `minor_unit=2` (see §20) |
| `CUR-02` | Currency | Persisted Historical FX Rates & Editor | Implemented | `currency.rs`, `app-shell-layout.tsx` | Never falls back to `1:1` |
| `CUR-03` | Currency | Display Currency Switcher | Implemented | `app/src/lib/currency-context.tsx` | `USD` / `Dual` / `KHR` modes |
| `CUR-04` | Currency | Exact Integer Minor-Unit Engine | Implemented | `src-tauri/src/domain/money.rs` | `i64` + `ROUND_HALF_UP` |
| `LED-01` | Ledger | System & Entity Ledger Accounts | Implemented | `src-tauri/src/domain/ledger.rs` | Auto-provisioned per currency |
| `LED-02` | Ledger | Zero-Sum Posting & DB Triggers | Implemented | `ledger.rs`, `0001_initial_schema.sql` | Zero-sum in Rust, not DB trigger |
| `LED-03` | Ledger | Reversal Mutation & `ledger_seq` | Implemented | `src-tauri/src/domain/ledger.rs` | Append-only history |
| `LED-04` | Ledger | Full Ledger Reconciliation | Implemented | `src-tauri/src/domain/ledger.rs` | 5 invariant checks |
| `ACC-01` | Accounts | Multi-Type Account Management | Implemented | `src-tauri/src/domain/accounts.rs` | 7 types, asset/liability |
| `ACC-02` | Accounts | Ledger-Derived Balances | Implemented | `accounts.rs`, `statement-sheet.tsx` | Index-only fast path |
| `ACC-03` | Accounts | Opening Balances (Liability Fix) | Implemented | `src-tauri/src/domain/accounts.rs` | Credits liability on + owed |
| `ACC-04` | Accounts | Account Archive, Restore & Sheet | Implemented | `app/src/features/accounts/` | Preserves ledger history |
| `TXN-01` | Transactions | Keyset Virtualized Register | Implemented | `transactions.rs`, `transactions-table.tsx` | `@tanstack/react-virtual` 56px rows |
| `TXN-02` | Transactions | Multi-Filter Search & Register Export | Implemented | `transactions-page.tsx` | `useDeferredValue` + filtered CSV |
| `TXN-03` | Transactions | Create/Edit w/ Optimistic Locking | Implemented | `transactions.rs`, `create-transaction-drawer.tsx` | Checks `version` |
| `TXN-04` | Transactions | Multi-Category Transaction Splits | Implemented | `transactions.rs`, `split-editor.tsx` | Sum == parent validated |
| `TXN-05` | Transactions | Append-Only Audit Trail & Drawer | Implemented | `transactions.rs`, `transaction-audit-drawer.tsx` | DB triggers block tamper |
| `TXN-06` | Transactions | Status Semantics & Archive/Restore | Implemented | `src-tauri/src/domain/transactions.rs` | Only `completed` posts |
| `TRF-01` | Transfers | Same-Currency Atomic Transfers | Implemented | `src-tauri/src/domain/transfers.rs` | Enforces negative-balance rule |
| `TRF-02` | Transfers | Cross-Currency FX Transfers & Fees | Implemented | `transfers.rs`, `transfer-dialog.tsx` | `fx_clearing` + spread fee/gain |
| `TRF-03` | Transfers | Transfer Archival via Reversal | Implemented | `src-tauri/src/domain/transfers.rs` | Reverses linked journal entry |
| `CAT-01` | Categories | Hierarchical Categories & Reassign | Implemented | `src-tauri/src/domain/categories.rs` | Moves ledger postings on archive |
| `CAT-02` | Categories | Custom Tags CRUD | Implemented | `src-tauri/src/domain/tags.rs` | Case-insensitive unique |
| `CAT-03` | Categories | Necessity & Tag Analytics | Implemented | `tags.rs`, `spending-by-tag-card.tsx` | 4 necessity tiers |
| `DSH-01` | Dashboard | 9-Widget Single-IPC Dashboard | Implemented | `dashboard.rs`, `dashboard-page.tsx` | Excludes archived recent txns |
| `DSH-02` | Dashboard | Period Switcher & Cash Flow Views | Implemented | `dashboard-page.tsx` | `current`/`month`/`30d`/`90d`/`ytd` |
| `DSH-03` | Dashboard | Customizable Layout Persistence | Implemented | `dashboard-layout-dialog.tsx` | Toggle + reorder + reset |
| `DSH-04` | Dashboard | Custom SVG Chart Library | Implemented | `app/src/components/charts/` | 9 charts, zero chart deps |
| `BUD-01` | Budgets | Calendar & Custom Financial Periods | Implemented | `src-tauri/src/domain/periods.rs` | IANA timezone + leap years |
| `BUD-02` | Budgets | Category-Tree Budgets & Thresholds | Implemented | `budgets.rs`, `budgets-page.tsx` | Includes subcategories + splits |
| `BUD-03` | Budgets | Positive-Only Rollover & Close | Implemented | `src-tauri/src/domain/budgets.rs` | Optional rollover cap |
| `BUD-04` | Budgets | Single-Currency Budget Overview | Implemented | `budgets.rs`, `budget-list.tsx` | Never mixes currencies |
| `SAV-01` | Savings | Linked & Earmark Savings Goals | Implemented | `savings.rs`, `savings-page.tsx` | 2 strategies, 4 statuses |
| `SAV-02` | Savings | Capacity Cap & Contribution Ledger | Implemented | `savings.rs`, `contribute-dialog.tsx` | Blocks over-allocation |
| `SAV-03` | Savings | Savings Projections & Archive | Implemented | `goal-projection-card.tsx` | Target-date pacing |
| `DBT-01` | Debts | Liabilities & Dedicated Ledger Acct | Implemented | `debts.rs`, `debts-page.tsx` | 6 types, 3 interest modes |
| `DBT-02` | Debts | Principal / Interest / Fee Splits | Implemented | `debts.rs`, `repayment-dialog.tsx` | Interest/fees hit expense cats |
| `DBT-03` | Debts | Accrued Interest Recording | Implemented | `debts.rs`, `debt-actions-dialogs.tsx` | Optional posted tx link |
| `DBT-04` | Debts | Amortization Projections | Implemented | `debts.rs`, `debt-projection-card.tsx` | Capped at 600 months |
| `ANL-01` | Analytics | Net Worth & Snapshot Caching | Implemented | `analytics.rs`, `net-worth-card.tsx` | `ledger_seq` + `rate_set_hash` |
| `ANL-02` | Analytics | Safe-to-Spend Calculator | Implemented | `analytics.rs`, `safe-to-spend-card.tsx` | Explains included/excluded |
| `ANL-03` | Analytics | Daily Spending Allowance | Implemented | `analytics.rs`, `daily-allowance-card.tsx` | Inclusive `days_remaining` |
| `ANL-04` | Analytics | Recurring Obligations & `auto_post` | Partial | `analytics.rs`, `recurring-obligations-panel.tsx` | `auto_post` flag never executed |
| `ANL-05` | Analytics | Emergency Fund Runway Planner | Implemented | `analytics.rs`, `emergency-fund-page.tsx` | Target months + override |
| `ANL-06` | Analytics | Reconciled Financial Reports | Partial | `reports.rs`, `reports-view.tsx` | 8 backend, 6 UI tabs (`expense`/`trends` unwired) |
| `ANL-07` | Analytics | Offline Smart Insights Engine | Implemented | `insights.rs`, `smart-insights-panel.tsx` | 7 deterministic rules |
| `NTF-01` | Notifications | Rule Evaluator & Deduplication | Implemented | `src-tauri/src/domain/notifications.rs` | `UNIQUE dedupe_key` |
| `NTF-02` | Notifications | In-App Bell & Notification Drawer | Implemented | `app/src/features/notifications/` | Unread count + mark read |
| `NTF-03` | Notifications | Native OS Push & Quiet Hours | Implemented | `notifications.rs`, `app-shell-layout.tsx` | Midnight-wrap quiet hours |
| `NTF-04` | Notifications | Preferences & Locked Security Cat | Implemented | `notifications-section.tsx` | DB enforces `security` locked |
| `IO-01` | I/O | CSV/XLSX/XLS Preview & Mapping | Implemented | `imports.rs`, `import-wizard-dialog.tsx` | Auto-suggests columns |
| `IO-02` | I/O | Staging, Currency Parse & Dedup | Implemented | `imports.rs`, `duplicate-review-step.tsx` | Scoped per `job_id` |
| `IO-03` | I/O | Atomic Batch Import Commit | Implemented | `src-tauri/src/domain/imports.rs` | Single SQL transaction |
| `IO-04` | I/O | Formula-Safe CSV/XLSX/PDF/JSON | Implemented | `exports.rs`, `data-export-dialog.tsx` | Atomic `.tmp` rename |
| `IO-05` | I/O | Legacy v0.1.0 JSON Migration | Implemented | `migration/legacy_v1.rs` | Isolated staging + checksums |
| `SEC-01` | Security | Argon2id App Lock (UI Screen Lock) | Partial | `applock.rs`, `security-section.tsx` | No idle timer / IPC gate |
| `SEC-02` | Security | App Lock Idle Timeout Setting | Placeholder | `applock.rs`, `security-section.tsx` | Stored only; no idle listener |
| `SEC-03` | Security | IPC-Layer App Lock Enforcement | Placeholder | `errors/mod.rs`, `commands/*.rs` | `AppError::Locked` unused |
| `SEC-04` | Security | Portable Argon2id `.zip` Backups | Implemented | `backup/service.rs`, `backup-section.tsx` | SHA-256 + atomic restore |
| `SEC-05` | Security | Scheduled Auto-Backups & Pruning | Implemented | `src-tauri/src/backup/service.rs` | Preserves manual & recovery |
| `SEC-06` | Security | Backup-on-Exit Setting | Placeholder | `backup/service.rs`, `lib.rs` | No `CloseRequested` hook |
| `SEC-07` | Security | Safe Local Workspace Reset | Implemented | `settings.rs`, `privacy-section.tsx` | Requires exact `"RESET"` |
| `UX-01` | UX | Obsidian/Gold & Alabaster System | Implemented | `tokens.css`, `components/ui/` | 14 UI primitives |
| `UX-02` | UX | Theme Switch w/ View Transition | Implemented | `theme-context.tsx`, `theme-init.js` | 520ms circular clip-path |
| `UX-03` | UX | English & Khmer (`km`) i18n | Implemented | `app/src/lib/i18n/` | 10/11 files populated; `misc.ts` empty |
| `UX-04` | UX | Motion Primitives & Reduced Motion | Implemented | `motion-primitives.tsx`, `providers.tsx` | Respects OS preference |
| `UX-05` | UX | Offline Self-Hosted Fonts & Logos | Implemented | `app/src/main.tsx`, `app/public/` | Zero external font CDNs |
| `WEB-01` | Web | Landing & Verified Download Page | Implemented | `app/src/features/landing/` | NSIS/MSI + SHA-256 copy |
| `WEB-02` | Web | Three.js 3D Hero Sculpture | Implemented | `hero-three-canvas.tsx` | WebGL fallback + theme sync |
| `WEB-03` | Web | GSAP + ScrollTrigger Choreography | Implemented | `landing-page.tsx` | Reduced-motion safe |
| `WEB-04` | Web | Interactive Landing Charts Demo | Implemented | `landing-page.tsx` | Live `USD`/`Dual`/`KHR` demo |
| `WEB-05` | Web | SEO, OG, JSON-LD, Robots & Sitemap | Implemented | `app/index.html`, `app/public/` | `xakufinance.com` canonical |
| `DEV-01` | Dev | Unified `run.ps1` / `run.bat` | Implemented | `scripts/run.ps1`, `scripts/run.bat` | 6 verification gates |
| `DEV-02` | Dev | Standalone Demo Data Seeder | Implemented | `scripts/seed-demo.ps1`, `seed_demo.rs` | 7 months USD/KHR data |
| `DEV-03` | Dev | Criterion & Scale Benchmarks | Implemented | `benches/`, `examples/benchmark_suite.rs` | `1k`–`1M` tx harness |
| `DEV-04` | Dev | GitHub Actions CI Workflow | Partial | `.github/workflows/ci.yml` | Missing `develop` & ESLint; no release wf |

**Inventory Totals:** **82 features** — **75 Implemented**, **4 Partial**, **3 Placeholder**, **0 Experimental**, **0 Disabled**, **0 Deprecated**, **0 Planned**, **0 Unverified**. *(Note: Build commit parity of the `2026-12-24` release `.exe`/installers against HEAD `9a55355` is marked unverified in §24.)*

---

## 07. User Interface, Visual Design, and User Experience

### Routes & Pages
| Route | Runtime | Component | Purpose |
|---|---|---|---|
| `/` | Browser | `LandingPage` | Marketing, live sample charts, Three.js hero, verified Windows download |
| `/` | Tauri | Redirect → `/app/dashboard` | Zero-friction desktop launch |
| `/download`, `/landing` | Both | `LandingPage` | Direct download/product showcase links (`/welcome` → `/`) |
| `/app/dashboard` | Tauri | `DashboardPage` | 9 customizable KPI, chart, budget, savings, and recent-tx widgets |
| `/app/analytics` | Tauri | `AnalyticsPage` | 5 tabs: Net Worth, Safe-to-Spend, Reports, Spending (Tags/Necessity), Insights |
| `/app/accounts` | Tauri | `StatementSheet` | Account balances, create/edit/archive/restore, opening balance |
| `/app/transactions` | Tauri | `TransactionsPage` | Virtualized ledger, filters, splits, audit drawer, CSV export |
| `/app/budgets` | Tauri | `BudgetsPage` | Category-tree budgets, rollover, period closing, overview |
| `/app/savings` | Tauri | `SavingsPage` | Linked-account & earmark goals, contributions, projections |
| `/app/debts` | Tauri | `DebtsPage` | Liabilities, principal/interest/fee repayments, accrued interest, payoff curves |
| `/app/emergency-fund` | Tauri | `EmergencyFundPage` | Runway status, configuration, monthly projection |
| `/app/settings` | Tauri | `SettingsPage` | 6 rail sections: Profile, Workspace, Security, Backup & Restore, Privacy & Data, Notifications |

### Visual Identity & Tokens (`app/src/styles/tokens.css`)
- **Dark Mode (Default — Obsidian & Gold):** `--bg: #0b0e11`, `--surface: #12161c`, `--surface-raised: #181e26`, `--border: #252d38`, `--text: #f3f1eb`, `--accent: #f0b90b`, `--positive: #10b981`, `--negative: #f43f5e`, `--warning: #f59e0b`, `--info: #38bdf8`.
- **Light Mode (Warm Alabaster & Brass):** `--bg: #f6f4ef`, `--surface: #ffffff`, `--surface-raised: #f0ede5`, `--accent: #f0b90b` (fill), `--accent-text: #8a6508` (contrast-adjusted text), `--positive: #087551`, `--negative: #be123c`.
- **Typography:** `Plus Jakarta Sans` (display), `Inter` (UI), `JetBrains Mono` (tabular monetary figures), and `Noto Sans Khmer` (automatic swap when `html[lang="km"]`).
- **Accessibility & UX:** Radix UI dialogs/menus with keyboard focus traps and `Esc` dismissal, `aria-label` / `aria-keyshortcuts` / `aria-current="page"`, focus return to `Ctrl+K` trigger, `mainRef.focus()` on route change, `role="status"` / `role="alert"` live regions, dedicated `ErrorState`, `EmptyState`, `Skeleton`, and `RouteErrorFallback` views.

---

## 08. Animation, Motion, and Interactive Experiences

| Surface | Mechanism | Timing / Easing | Reduced-Motion Handling |
|---|---|---|---|
| **Theme Toggle** | View Transitions API radial `clip-path` (`theme-context.tsx`) | `520ms`, `cubic-bezier(0.4, 0, 0.2, 1)` | Instant commit, skips transition |
| **Route Entry** | `PageFadeIn` (`motion/react`) | `280ms`, `y: 8 → 0`, `[0.23, 1, 0.32, 1]` | `duration: 0`, `initial={false}` |
| **Dashboard Cards** | `MotionStagger` + `MotionStaggerItem` | `staggerChildren: 0.055s`, `delay: 0.02s`, `360ms` | Disabled via `useReducedMotion()` |
| **Card Hover Lift** | `MotionCard` (`hoverLift`) | `y: -2`, `180ms`, `UI_EASE_OUT` | Disabled |
| **Landing Hero** | GSAP timeline (`.hero-stagger`) | `720ms`, `stagger: 0.08`, `y: 22`, `power3.out` | Gated by `gsap.matchMedia()` |
| **Landing Sections** | GSAP `ScrollTrigger` (`.scroll-reveal`) | `650ms`, `start: "top 86%"`, `once: true` | Gated by `gsap.matchMedia()` |
| **3D Hero Loop** | Three.js `requestAnimationFrame` (`hero-three-canvas.tsx`) | Continuous coin bob/spin, bar wave, particle drift, pointer parallax | Single static `renderer.render()` frame |
| **CSS Transitions** | `tailwind.css` `@keyframes xaku-fade-up` + token durations | `--dur-fast: 120ms`, `--dur-base: 180ms`, `--dur-slow: 280ms` | `@media (prefers-reduced-motion: reduce)` |

---

## 09. Graphics, 3D, and Visualization Systems

### Three.js Landing Hero Sculpture (`app/src/features/landing/components/hero-three-canvas.tsx`)
- **Renderer:** `THREE.WebGLRenderer` (`antialias: true`, `alpha: true`, `powerPreference: "high-performance"`, pixel ratio clamped `<= 2`), guarded by WebGL capability probe.
- **Camera & Lighting:** `PerspectiveCamera` (`fov: 40`, `near: 0.1`, `far: 100`), positioned `(0.3, 1.35, 8.2)`. Lit by `AmbientLight` (`1.15`), warm key `DirectionalLight` (`0xfff4d4`, `2.1`), and emerald rim `DirectionalLight` (`0x34d399`, `1.1`).
- **Scene Graph (`rig` group):**
  - Base `RingGeometry` platform + wireframe `LineSegments` floor axes
  - 6 ascending `BoxGeometry` financial growth bars with `EdgesGeometry` outlines (peak 2 bars in gold, first 4 in emerald)
  - Smooth `CatmullRomCurve3` → `TubeGeometry` trend arc spanning bar peaks
  - Levitating minted coin (`CylinderGeometry` + `TorusGeometry` rim + dual hexagonal `RingGeometry` emblems)
  - 140 ambient golden `Points` particles with `sizeAttenuation: true`
- **Responsiveness & Cleanup:** `ResizeObserver` shifts camera/rig/scale at `< 768px`. Theme changes update material colors/emissives/opacities in-place without rebuilding geometry. Full disposal of geometries, materials, renderer, listeners, and observer on unmount.

### Custom SVG Chart Suite (`app/src/components/charts/`)
- Zero external chart library dependencies. Uses CSS variables (`--chart-1`..`--chart-8`, `--chart-income`, `--chart-expense`, `--chart-grid`, `--chart-tooltip-*`) for instant dark/light theme fidelity and deuteranopia-conscious differentiation.
- Includes `CashFlowForecastChart`, `FinancialLineAreaChart`, `GroupedBarChart`, `DivergingBarChart`, `WaterfallChart`, `RankedHorizontalBarChart`, `FinancialDonutChart`, `StackedComparisonBar`, and `KpiSparkline`, wrapped in `ChartCard`.

---

## 10. Functional Logic and Workflows

### Double-Entry Transaction Posting & Edit Flow
```mermaid
sequenceDiagram
    participant UI as React UI (Create/Edit Drawer)
    participant IPC as Tauri IPC (commands/transactions.rs)
    participant Dom as domain/transactions.rs
    participant Led as domain/ledger.rs
    participant DB as SQLCipher (writer Mutex)

    UI->>IPC: invoke("create_transaction" / "update_transaction", payload)
    IPC->>Dom: Execute inside conn.transaction()
    Dom->>Dom: Validate minor units, category/splits sum, optimistic version
    alt Edit existing completed tx
        Dom->>Led: reverse_entry(old_je_id, reason)
        Led->>DB: Increment ledger_seq, insert negated postings, mark old JE reversed
    end
    alt status == "completed"
        Dom->>Led: post_entry(EntrySpec)
        Led->>Led: Assert currency match & SUM(amount_minor) == 0 per currency
        Led->>DB: Increment ledger_seq, insert journal_entry + postings
    end
    Dom->>DB: Upsert txn_transaction (+ splits/tags) & append txn_transaction_audit
    Dom->>DB: COMMIT (atomic)
    DB-->>UI: Return TransactionRecord
```

### Key Domain Formulas
- **Per-Currency Ledger Balance Invariant:** $\sum_{p \in \text{JE},\, p.\text{currency} = c} p.\text{amount\_minor} = 0$ for every posted journal entry and every currency $c$.
- **Unallocated Savings Capacity (`savings.rs`):**
  $$\text{capacity} = \text{account\_balance} - \text{pending\_outflows} - \sum \text{allocated\_minor}_{\text{active, achieved, paused}}$$
- **FX Conversion (`money.rs`):** Uses `rust_decimal` with `MidpointAwayFromZero` (`ROUND_HALF_UP`):
  $$\text{converted\_minor} = \operatorname{round\_half\_up}\!\left(\frac{\text{amount\_minor}}{10^{\text{from\_mu}}} \times \text{rate} \times 10^{\text{to\_mu}}\right)$$
- **Net Worth (`analytics.rs`):** $\text{net\_worth\_minor} = \text{assets\_minor} - \text{liabilities\_minor}$, cached per `(as_of_date, reporting_currency_code)` and invalidated when `(ledger_seq, rate_set_hash)` changes.
- **Safe-to-Spend (`analytics.rs`):** Spendable liquid asset balances minus pending outflows, active savings earmarks, and reserved upcoming recurring obligations.
- **Daily Allowance (`analytics.rs`):** Remaining capacity divided by inclusive `days_remaining(range, today)` (0 if past end date).

---

## 11. Data Management and Storage

- **Engine:** Embedded SQLCipher 4 (`data/finance.db`), `WAL` mode, `synchronous = FULL`, `foreign_keys = ON`.
- **Migrations:** Embedded via `include_str!` in `src-tauri/src/database/migrations.rs` and tracked in `_schema_migrations` (`v1`: `0001_initial_schema.sql`, `v2`: `0002_performance_indexes.sql`).
- **Schema Totals:** **39 tables**, **7 triggers**, **41 indexes** (35 in v1 + 6 covering/partial in v2).
- **Local Directory Layout (`AppPaths`):** Under Tauri's `app_local_data_dir()` (`%LOCALAPPDATA%\com.xakuprojects.xakufinance\` on Windows): `data/finance.db`, `backups/automatic/`, `backups/recovery/`, `config/`, `logs/`, `cache/`, `temporary/`.

```mermaid
erDiagram
    ref_currency ||--o{ account : currency_code
    ref_currency ||--o{ exchange_rate : base_or_quote
    account ||--|| ledger_account : owner_id
    account ||--o{ txn_transaction : account_id
    account ||--o| opening_balance : account_id
    txn_transaction }o--o| journal_entry : current_journal_entry_id
    journal_entry ||--|{ posting : journal_entry_id
    ledger_account ||--o{ posting : ledger_account_id
    txn_transaction ||--o{ txn_transaction_split : transaction_id
    txn_transaction ||--o{ txn_transaction_tag : transaction_id
    tag ||--o{ txn_transaction_tag : tag_id
    txn_transaction ||--o{ txn_transaction_audit : transaction_id
    txn_transaction ||--o| transfer : transaction_id
    category ||--o{ category : parent_id
    category ||--o{ budget : category_id
    budget ||--o{ budget_period : budget_id
    budget_period ||--o| budget_rollover : budget_period_id
    savings_goal ||--o{ savings_contribution : goal_id
    savings_goal ||--o{ savings_allocation : goal_id
    liability ||--|| ledger_account : ledger_account_id
    liability ||--o{ debt_repayment : liability_id
    liability ||--o{ debt_interest_record : liability_id
    import_job ||--o{ import_record : import_job_id
    import_record ||--o{ duplicate_candidate : import_record_id
    notification ||--o{ notification_delivery : notification_id
```

### Table Groups (39 Tables)
1. **Configuration (5):** `ref_currency`, `workspace`, `dashboard_layout`, `app_settings`, `exchange_rate`
2. **Financial Core (6):** `account`, `category`, `tag`, `ledger_account`, `journal_entry`, `posting`
3. **Transactions & Transfers (6):** `txn_transaction`, `txn_transaction_split`, `txn_transaction_tag`, `txn_transaction_audit`, `opening_balance`, `transfer`
4. **Planning & Analytics (14):** `financial_period`, `budget`, `budget_period`, `budget_rollover`, `savings_goal`, `savings_contribution`, `savings_allocation`, `liability`, `debt_repayment`, `debt_interest_record`, `emergency_fund_config`, `net_worth_snapshot`, `recurring_obligation`, *(plus `_schema_migrations` tracking table)*
5. **Operations & Recovery (9):** `notification`, `notification_preference`, `notification_delivery`, `import_job`, `import_record`, `duplicate_candidate`, `export_job`, `backup_record`, `restore_record`

*(Count: 5 + 6 + 6 + 13 + 9 = 39 tables created in `0001_initial_schema.sql`, plus `_schema_migrations` created by `migrations.rs` = 40 runtime tables total.)*

---

## 12. APIs, Integrations, and Public Interfaces

XakuFinance has **no HTTP backend or external APIs**. All desktop communication happens over **122 registered Tauri 2 IPC commands** (`src-tauri/src/lib.rs`) returning structured `AppError` envelopes (`VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `DATABASE_ERROR`, `ENCRYPTION_ERROR`, `IO_ERROR`, `PERMISSION_DENIED`, `APP_LOCKED`, `INTERNAL_ERROR`).

| Command Module (`src-tauri/src/commands/`) | Count | Commands |
|---|---:|---|
| `system.rs` | 3 | `get_app_info`, `health_check`, `initialize_workspace` |
| `currency.rs` | 4 | `list_currencies`, `upsert_currency`, `list_exchange_rates`, `upsert_exchange_rate` |
| `accounts.rs` | 7 | `list_accounts`, `get_account`, `create_account`, `update_account`, `archive_account`, `restore_account`, `set_opening_balance` |
| `categories.rs` | 4 | `list_categories`, `create_category`, `update_category`, `archive_category` |
| `tags.rs` | 5 | `list_tags`, `create_tag`, `update_tag`, `delete_tag`, `get_tag_analytics` |
| `transactions.rs` | 8 | `list_transactions`, `get_transaction`, `create_transaction`, `update_transaction`, `archive_transaction`, `restore_transaction`, `get_transaction_audit`, `reconcile_ledger` |
| `transfers.rs` | 4 | `list_transfers`, `get_transfer`, `create_transfer`, `archive_transfer` |
| `budgets.rs` | 9 | `list_financial_periods`, `create_financial_period`, `list_budgets`, `create_budget`, `update_budget`, `archive_budget`, `list_budget_periods`, `close_budget_period`, `get_budget_overview` |
| `savings.rs` | 8 | `list_savings_goals`, `create_savings_goal`, `update_savings_goal`, `archive_savings_goal`, `restore_savings_goal`, `list_savings_contributions`, `record_savings_contribution`, `get_savings_projection` |
| `debts.rs` | 10 | `list_liabilities`, `create_liability`, `update_liability`, `archive_liability`, `restore_liability`, `list_debt_repayments`, `record_debt_repayment`, `list_debt_interest`, `record_accrued_interest`, `get_debt_projection` |
| `analytics.rs` | 11 | `list_recurring_obligations`, `create_recurring_obligation`, `update_recurring_obligation`, `delete_recurring_obligation`, `get_net_worth`, `get_net_worth_history`, `get_safe_to_spend`, `get_daily_allowance`, `get_emergency_fund_status`, `update_emergency_fund_config`, `get_emergency_fund_projection` |
| `reports.rs` | 8 | `get_income_report`, `get_expense_report`, `get_category_report`, `get_cash_flow_report`, `get_trends_report`, `get_budget_report`, `get_savings_report`, `get_debt_report` |
| `insights.rs` | 1 | `get_insights` |
| `dashboard.rs` | 4 | `get_dashboard`, `get_dashboard_layout`, `save_dashboard_layout`, `reset_dashboard_layout` |
| `notifications.rs` | 7 | `list_notifications`, `get_unread_count`, `mark_notification_read`, `mark_all_notifications_read`, `get_notification_preferences`, `update_notification_preferences`, `evaluate_notifications` |
| `settings.rs` | 10 | `get_workspace_settings`, `update_workspace_settings`, `get_workspace_summary`, `get_storage_diagnostics`, `reset_local_data`, `get_app_lock_status`, `set_app_lock`, `unlock_app`, `lock_app_now`, `disable_app_lock` |
| `imports.rs` | 7 | `preview_import_file`, `stage_import`, `list_import_jobs`, `list_import_records`, `resolve_import_duplicate`, `commit_import_job`, `cancel_import_job` |
| `exports.rs` | 2 | `export_data`, `list_exports` |
| `migration.rs` | 2 | `preview_legacy_migration`, `execute_legacy_migration` |
| `backup.rs` | 8 | `create_backup`, `verify_backup`, `restore_backup`, `list_backups`, `delete_backup`, `get_backup_settings`, `update_backup_settings`, `run_scheduled_backup_if_due` |

*Total verified: **122 commands** registered in `tauri::generate_handler![]`.*

---

## 13. Core Algorithms and Technical Mechanisms

- **Index-Only Balance Fast Path (`ledger.rs::postings_balance`):** Executes an O(1) check for any `pending`/`cancelled` journal entries; when none exist, sums `posting.amount_minor` directly off covering index `ix_posting_cov_la_je_amt` without joining `journal_entry`.
- **Snapshot Cache Invalidation (`analytics.rs`):** `get_net_worth` hashes active FX rates into `rate_set_hash` and compares `(ledger_seq, rate_set_hash)` against `net_worth_snapshot` before scanning ledger postings.
- **Descendant Category Tree Aggregation (`budgets.rs`):** Collects target category ID plus all descendants in-memory and queries completed non-archived expenses across both direct and split transactions.
- **Import Amount Normalization & Fingerprinting (`imports.rs`):** Strips `$`, `៛`, currency codes, commas, spaces, and converts `(12.34)` accounting notation to signed strings before `parse_money`. Scores potential duplicates against existing transactions scoped strictly to `job_id`.
- **Formula-Injection Sanitization (`exports.rs`):** Prefixes CSV/XLSX cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`. Converts non-ASCII currency glyphs (`៛` → `KHR `) for PDF Type1 Helvetica encoding.
- **Atomic Database Replacement (`database/connection.rs`):** Checkpoints WAL, closes writer + reader mutexes, saves timestamped recovery copy, strips sidecars, swaps staged DB, verifies cipher/integrity/migrations, and rolls back automatically on error.
- **Deterministic Offline Insights (`insights.rs`):** Pure rule engine comparing 30-day vs 90-day category spend, budget health, goal deadlines (`<= 30 days`), highest-APR debt, emergency runway, missing FX pairs, and ledger balance.

---

## 14. Assets, Content, and Resource Management

- **Public Web Assets (`app/public/`):** `XakuFinance.png` (339 KB), `XakuFinance.svg` (268 KB), `theme-init.js` (615 B), `robots.txt`, `sitemap.xml`.
- **Desktop Bundle Icons (`src-tauri/icons/`):** `icon.ico`, `icon.icns`, `icon.png`, `32x32` / `64x64` / `128x128` / `128x128@2x`, Windows Tile `Square*Logo.png`, `StoreLogo.png`.
- **Bundled Fonts (`app/src/main.tsx`):** `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`, `@fontsource/noto-sans-khmer` (zero network fetches).
- **Localization (`app/src/lib/i18n/km/`):** 10 populated translation modules (`accounts.ts` 164L, `analytics.ts` 271L, `dashboard.ts` 114L, `debts.ts` 190L, `landing.ts` 260L, `planning.ts` 270L, `settings.ts` 400L, `shell.ts` 123L, `transactions.ts` 177L, `ui.ts` 103L) + empty `misc.ts` (2L).
- **Test Fixture:** `tests/fixtures/legacy_export_v1_sample.json` (313 KB).
- **Gitignored Local Artifact:** `backups/legacy_v0_1_0_backup_2026-12-07.json` (811 KB, not tracked in git).

---

## 15. Security, Privacy, and Permissions

- **Encryption at Rest:** SQLCipher 4 (`AES-256-CBC` + `HMAC-SHA512`), `PRAGMA cipher_compatibility = 4`. Refuses plaintext fallback if SQLCipher is inactive.
- **Key Custody:** Random 256-bit hex key stored in Windows Credential Manager (`keyring` crate). No keys in source code, config files, or environment variables.
- **Portable Backups & App Lock Crypto:** Argon2id (`m_cost = 19,456 KiB`, `t_cost = 2`, `p_cost = 1` for backups; `Argon2::default()` PHC hash for App Lock) with 16-byte random `OsRng` salt and SHA-256 manifest verification.
- **Strict Offline CSP (`src-tauri/tauri.conf.json`):** `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src ipc: http://ipc.localhost https://ipc.localhost`. External theme boot script lives at `/theme-init.js` (no inline `<script>`).
- **Least-Privilege Capabilities (`src-tauri/capabilities/default.json`):** Window `main` only; grants `core:default`, `dialog:allow-open`, `dialog:allow-save`, `notification:default`, `opener:allow-open-path`, `opener:allow-reveal-item-in-dir`, `process:default`, `window-state:default`.
- **Spreadsheet Export Hardening:** Formula-injection escaping on CSV/XLSX.
- **Known Security Concerns (Confirmed in Code):**
  1. **UI-Only App Lock:** `AppError::Locked` is never enforced in financial IPC command handlers; anyone able to invoke Tauri IPC while the lock screen is shown can bypass the UI gate.
  2. **No Idle Auto-Lock Timer:** `auto_lock_minutes` is persisted without an activity monitor.
  3. **No Brute-Force Rate Limiting / Backoff:** `unlock_app()` verifies Argon2id on every call without cooldown throttling (mitigated partially by Argon2id's computational cost).
  4. **Unsigned Windows Installers:** README notes installers are unsigned, triggering SmartScreen warnings (users verify via `SHA256SUMS.txt`).

---

## 16. Performance and Resource Optimization

### Implemented Optimizations
- Persistent cached `query_only` SQLCipher reader handle + `128 MB` page cache (`cache_size = -131072`) + `temp_store = MEMORY`.
- `0002_performance_indexes.sql`: 6 covering and partial indexes on `posting`, `journal_entry`, and `txn_transaction` (including `ix_txn_splits_only_cov`).
- Index-only balance fast path (`postings_balance`) when no `pending`/`cancelled` entries exist.
- `net_worth_snapshot` cache pre-check keyed by `(ledger_seq, rate_set_hash)`.
- Keyset pagination + batched split/tag hydration + `@tanstack/react-virtual` fixed-height rows.
- Vite `manualChunks` isolating `vendor-three` and `vendor-gsap`, plus route-level `React.lazy()`.

### Previously Recorded Measurements (from `docs/PERFORMANCE.md`, NOT re-run in this session)
> *Environment per `docs/PERFORMANCE.md` (2026-12-07, `--release`, i7-10750H, 15.83 GB RAM, Windows 11, `OPENSSL_NO_ASM=1`)*:
> - Cold init + migrations v1–v2 + workspace seed: `39.744 ms`; existing DB cold open: `12.263 ms` p50.
> - At `10,000` tx (`22.20 MB` encrypted DB): `get_net_worth` `0.097 ms` p50, `list_accounts` `0.656 ms` p50, `transaction_search_filter (50)` `0.736 ms` p50, `create_transaction` `3.387 ms` p50, `get_dashboard` `53.803 ms` p50, 1,000-row CSV import `548.80 ms`.
> - At `100,000` tx (`220.66 MB`): 12-month reports took ~`7.18–7.84 s` p50 (pre-final consolidation) because `OPENSSL_NO_ASM=1` forces software AES and reports lack monthly pre-aggregation.

---

## 17. Platform Compatibility and Configuration

- **Verified Target OS:** Windows 10 / 11 x64 (`x86_64-pc-windows-msvc`), WebView2 runtime bootstrapper embedded in installer.
- **Unverified / Not Yet Configured:** macOS and Linux builds (`Cargo.toml` enables only `keyring` `windows-native`; `tauri.conf.json` bundles only `["nsis", "msi"]`).
- **Build Environment Variables:** `OPENSSL_NO_ASM=1` (software AES fallback for bundled OpenSSL without `nasm`), `PERL` (Strawberry or XAMPP Perl required to compile vendored OpenSSL), `RUST_LOG` (optional tracing filter; default `xakufinance=info,warn`).
- **Client `localStorage` Keys:** `theme`, `xaku-language`, `xaku_currency_mode`, `xaku_usd_khr_rate`.
- **Database `app_settings` Keys:** `app_lock`, `backup_settings`.

---

## 18. Build, Deployment, Packaging, and Distribution

### Prerequisites (Windows)
- Node.js `>= 20` + npm, Rust `>= 1.77` + MSVC Build Tools 2022, Perl (XAMPP `C:\xampp\perl\bin` or Strawberry Perl).

### Verified Commands
```powershell
.\scripts\run.ps1             # Launch desktop binary + web landing page (default)
.\scripts\run.ps1 desktop     # Launch existing release binary (-Rebuild to rebuild)
.\scripts\run.ps1 web         # Serve landing page at http://localhost:5173
.\scripts\run.ps1 dev         # Hot-reload Tauri + Vite dev mode (-OpenWeb optional)
.\scripts\run.ps1 test        # Run all 6 gates: tsc, vitest, vite build, fmt, clippy, cargo test
.\scripts\run.ps1 build       # Production binary + NSIS (.exe) & MSI installers
.\scripts\seed-demo.ps1       # Reset vault (with recovery backup) & seed 7 months demo data
```

### Existing Release Artifacts (Inspected on Disk)
| Artifact | Size | Last Modified |
|---|---|---|
| `src-tauri/target/release/xakufinance.exe` | `30,100,480` B (`28.71 MiB`) | `2026-12-24 11:06:35` |
| `src-tauri/target/release/bundle/nsis/XakuFinance_1.0.0_x64-setup.exe` | `10,362,857` B (`9.88 MiB`) | Present |
| `src-tauri/target/release/bundle/msi/XakuFinance_1.0.0_x64_en-US.msi` | `13,443,072` B (`12.82 MiB`) | Present |

*(Matches exact sizes advertised in `landing-data.ts` and `README.md`. Note: CI release workflow was removed in commit `2b1377e`; releases are currently built locally.)*

---

## 19. Testing and Quality Assurance

### Test Inventory
- **Frontend (`app/src/`, 24 test files — Vitest + Testing Library + jsdom):**
  - Core/UI: `charts.test.tsx`, `money.test.tsx`, `ui.test.tsx`, `money.test.ts`, `theme-context.test.tsx`, `i18n-context.test.tsx`
  - Features: `net-worth-card`, `reports-view`, `safe-to-spend-card`, `spending-by-tag-card`, `budget-card`, `dashboard-page`, `debt-card`, `emergency-fund-card`, `column-mapping-step`, `landing-page`, `notification-bell`, `data-export-dialog`, `savings-goal-card`, `theme-preview-picker`, `settings-page`, `split-editor`, `transactions-table`, `transfer-dialog`
- **Rust Integration & Property Tests (`src-tauri/tests/`, 7 suites, 24 test markers):**
  - `backup_restore.rs` (3), `financial_core.rs` (6), `financial_properties.rs` (3 `proptest!`), `import_export.rs` (2), `legacy_migration.rs` (3), `planning_and_analytics.rs` (6), `sqlcipher_verification.rs` (1)
- **Rust Unit Tests (`src-tauri/src/`, 4 markers):** `money.rs` (3), `periods.rs` (1)

### Executed in This Analysis Session (Non-Destructive)
| Check | Command | Result |
|---|---|---|
| TypeScript Typecheck | `npm --prefix app run typecheck` | **PASS** (exit `0`) |
| ESLint | `npm --prefix app run lint` | **PASS** (exit `0`, 0 warnings/errors) |
| Static `TODO`/`FIXME`/stub scan | Recursive PowerShell scan of `app/src` + `src-tauri/src` | **0 markers found** |
| Vitest / Vite build / Rust fmt / Clippy / Cargo test | *Not executed in this documentation pass* | **Unverified this session** |

---

## 20. Current Limitations, Contradictions, and Technical Debt

### Confirmed Code Gaps & Incomplete Implementations
1. **Unwired Backend Reports (`ANL-06`):** `get_expense_report` and `get_trends_report` exist in Rust and `analytics-api.ts` but have no tabs in `ReportsView` (only 6 of 8 reports visible).
2. **`recurring_obligation.auto_post` Not Executed (`ANL-04`):** Persisted in DB and editable via API, but nothing auto-posts due obligations.
3. **App Lock Gaps (`SEC-01`, `SEC-02`, `SEC-03`):** `AppError::Locked` is never enforced in financial IPC handlers, and `auto_lock_minutes` has no idle timer.
4. **`backup_on_exit` Hook Missing (`SEC-06`):** Persisted in `backup_settings` and exposed in UI, with no `CloseRequested` window event handler in `src-tauri/src/lib.rs`.
5. **Orphaned Component:** `app/src/components/theme-toggle.tsx` (`ThemeToggle`) is unused anywhere; `AnimatedThemeToggler` replaced it.
6. **Stale Dev Proxy:** `app/vite.config.ts` still defines `/api -> http://127.0.0.1:8000` left over from the deleted v0.1.0 Django backend.
7. **Empty i18n Bucket:** `app/src/lib/i18n/km/misc.ts` is `{}` (harmless, 10 other modules are populated).
8. **CI Coverage Gap (`DEV-04`):** `.github/workflows/ci.yml` omits active branch `develop` and skips `npm run lint`; automated release workflow was removed (`2b1377e`).
9. **Release Binary Freshness:** `xakufinance.exe` timestamp is `2026-12-24 11:06:35`, ~84 seconds *before* commit `9a55355` (`2026-12-24 11:07:59 +0700`, full Khmer translations)—verify whether the binary contains the final commit before distributing.
10. **Windows-Only Keyring & Bundle:** `Cargo.toml` specifies `keyring` `windows-native` only; `tauri.conf.json` builds only NSIS/MSI.
11. **Frontend Float Display Math:** `currency-context.tsx` uses JS `parseFloat` and float `*`/`/` for live dual-currency display conversion, and `money.ts` uses `10 ** minorUnit`/`parseInt` (display-only; authoritative writes stay in Rust `i64`/`rust_decimal`, but slightly diverges from `.AGENT.md`'s strict "formatting only" phrasing).
12. **Large-Scale Report Latency & Software AES:** `OPENSSL_NO_ASM=1` disables hardware AES acceleration; uncached 12-month reports hit ~7s at 100k tx per `docs/PERFORMANCE.md`.

### Confirmed Documentation-vs-Code Contradictions
| Claim in Docs / Copy | Actual Code Reality | Where Found |
|---|---|---|
| "KHR (0 decimals)" / "0 decimal places (integer Riel)" | `0001_initial_schema.sql` seeds `('KHR', ..., 2, 1)` (`minor_unit = 2`), `money.rs` tests assert `4_202_500` for `42025.00 KHR`, while `formatKhr()` formats with `maximumFractionDigits: 0` | `README.md`, `landing-data.ts` vs `0001_initial_schema.sql`, `money.rs`, `currency-context.tsx` |
| "SQLite triggers reject unbalanced journal entries" | 7 triggers enforce immutability & posting currency match; **zero-sum balancing is enforced in Rust (`ledger.rs::post_entry`)**, not a DB trigger | `README.md`, `landing-data.ts` vs `0001_initial_schema.sql` |
| "112" / "112+ IPC commands" | **122** commands registered in `tauri::generate_handler![]` | `README.md`, `ROADMAP.md`, `CHANGELOG.md` vs `src-tauri/src/lib.rs` |
| "Recharts" in architecture diagram | Zero charting library deps; custom SVG charts in `app/src/components/charts/` | `README.md` vs `app/package.json` |
| `frontend/` directory | Actual folder is `app/` | `README.md` |
| `docs/api/IPC_SPECIFICATION.md` & `scripts/test.ps1` | Actual paths: `docs/IPC_SPECIFICATION.md` & `scripts/run.ps1 test` | `.AGENT.md` |
| `ruff`, `mypy`, `pytest`, `OpenAPI`, `cross-tenant test`, `ATOMIC_REQUESTS` | Leftover v0.1.0 Python/Django references in Definition of Done | `.AGENT.md` §7–8 |
| `updater` plugin listed | `tauri-plugin-updater` is **not** in `Cargo.toml` or `lib.rs` | `docs/FEATURE_PARITY.md` |
| GitHub Actions release workflow exists | Removed in commit `2b1377e`; only `ci.yml` remains | `README.md`, `CHANGELOG.md` |
| `%LOCALAPPDATA%/XakuFinance/` path | Tauri 2 resolves `app_local_data_dir()` from `identifier` → `%LOCALAPPDATA%\com.xakuprojects.xakufinance\` | `paths.rs` doc comment & `README.md` vs `tauri.conf.json` & `seed-demo.ps1` |

---

## 21. Missing Features and Improvement Opportunities

Every recommendation below aligns directly with XakuFinance's local-first single-user purpose (no unnecessary cloud/auth/SaaS bloat):

1. **Enforce App Lock at IPC Layer (`SEC-03`) & Add Idle Auto-Lock Timer (`SEC-02`)** — Wire a central `ensure_unlocked()` guard across financial commands and a frontend inactivity timer reading `auto_lock_minutes`. *(Complexity: Low–Medium)*
2. **Wire `backup_on_exit` to Tauri `CloseRequested` Event (`SEC-06`)** — Trigger a quick automatic backup on graceful shutdown when enabled. *(Complexity: Low)*
3. **Wire Expense & Trends Reports into `ReportsView` (`ANL-06`)** — Expose the two already-implemented backend report commands (`get_expense_report`, `get_trends_report`) as UI tabs. *(Complexity: Low)*
4. **Implement or Clarify `recurring_obligation.auto_post` (`ANL-04`)** — Either run a catch-up auto-poster on app launch (idempotent by `(obligation_id, due_date)` dedupe key) or remove the misleading toggle until ready. *(Complexity: Medium)*
5. **Reconcile KHR `minor_unit` Documentation & Formatting** — Decide explicitly whether KHR should stay `minor_unit = 2` (matching existing DBs & tests) or migrate carefully, and align `README.md`, `landing-data.ts`, and `formatKhr()` consistently. *(Complexity: Low for docs alignment; High if migrating stored minor units)*
6. **Clean Up Stale Docs, CI Triggers & Dead Code** — Update `README.md`, `.AGENT.md`, remove unused `theme-toggle.tsx` and Vite `/api` proxy, add `develop` + `eslint` to `ci.yml`, and verify/rebuild release binaries from HEAD. *(Complexity: Low)*
7. **Monthly Pre-Aggregated Materialized Ledger Summaries** — Keep 12-month reports `< 50 ms` above `100k–1M` transactions (already noted in `docs/ROADMAP.md`). *(Complexity: Medium–High)*
8. **Hardware AES OpenSSL Release Builds** — Install `nasm` in build/CI pipeline to drop `OPENSSL_NO_ASM=1`. *(Complexity: Low–Medium)*
9. **Cross-Platform Packaging (macOS & Linux)** — Enable platform `keyring` features (`apple-native`, `sync-secret-service`) and Tauri bundle targets. *(Complexity: Medium)*

---

## 22. Recommended Development Roadmap

| Priority | Feature or Improvement | Expected Impact | Complexity | Dependencies |
|---|---|---|---|---|
| **P0 — Critical** | Enforce `AppError::Locked` inside IPC handlers when App Lock is active | Closes UI-only lock bypass | Low–Medium | `applock.rs`, `commands/*.rs` |
| **P1 — High** | Implement idle `auto_lock_minutes` timer & `backup_on_exit` window close hook | Delivers behavior promised by existing Settings toggles | Low | `app-shell-layout.tsx`, `lib.rs` |
| **P1 — High** | Decide & implement/remove `recurring_obligation.auto_post` execution | Eliminates silent no-op setting | Medium | `analytics.rs`, `transactions.rs` |
| **P1 — High** | Update `ci.yml` (`develop` branch + ESLint) & verify release binary matches `9a55355` | Prevents unverified regressions & stale installer shipping | Low | `.github/workflows/ci.yml` |
| **P2 — Medium** | Add `Expense` and `Trends` tabs to `ReportsView` | Surfaces 2 completed Rust report engines to users | Low | `reports-view.tsx` |
| **P2 — Medium** | Reconcile README, `.AGENT.md`, `landing-data.ts` (KHR precision, 122 IPC, `app/`, custom SVG charts, triggers) | Eliminates doc/code drift for devs & agents | Low | Docs + `landing-data.ts` |
| **P2 — Medium** | Clean up orphaned `theme-toggle.tsx`, stale Vite `/api` proxy, empty `km/misc.ts` | Reduces dead code & confusion | Low | `app/` |
| **P2 — Medium** | Enable `nasm` hardware AES for OpenSSL release builds | Accelerates SQLCipher page decryption on large DBs | Low–Medium | Windows build env |
| **P3 — Low** | Pre-aggregated monthly ledger summary table for `100k–1M+` tx reports | `< 50 ms` uncached 12-mo reports at huge scale | Medium–High | Schema migration `v3` |
| **P3 — Low** | macOS (`.dmg`) & Linux (`.AppImage`/`.deb`) packaging + `keyring` features | Expands beyond Windows x64 | Medium | `Cargo.toml`, `tauri.conf.json` |
| **P3 — Low** | Optional signed auto-updater (`tauri-plugin-updater`) | Streamlines desktop upgrades | Medium | Signing key infrastructure |

---

## 23. AI Agent Project Context

- **What it is:** XakuFinance v1.0.0 — offline, local-first Windows desktop personal finance app (Tauri 2 + Rust + SQLCipher 4 + React 19 + TS + Vite 6) sharing `app/` with a browser-only Three.js/GSAP landing & download site.
- **Core invariants (never violate):**
  1. **Money math:** `i64` minor units + `rust_decimal` (`ROUND_HALF_UP`) in Rust; never floats in DB or backend writes.
  2. **Ledger truth:** Balances derive strictly from `posting`; never add writable balance columns.
  3. **Zero-sum per currency:** Every posted `journal_entry` sums to `0` per currency (`fx_clearing` for cross-currency).
  4. **Immutability:** Never mutate/delete posted entries, postings, or audits—use `reverse_entry()`.
  5. **Status:** Only `completed` non-archived transactions post; `pending`/`cancelled` never affect balances.
  6. **Atomic writes:** Wrap multi-table financial writes inside `conn.transaction()` on `DatabaseManager::with_writer`.
  7. **No online auth / cloud / telemetry / external CDNs**; keep strict CSP (`script-src 'self'`).
- **Actual directory note:** Frontend is **`app/`** (not `frontend/`). Docs live under **`docs/`** (`docs/IPC_SPECIFICATION.md`, not `docs/api/`). Runner is **`scripts/run.ps1`**.
- **Existing capabilities not to duplicate:** 122 registered Tauri IPC commands, 9 custom SVG charts (`app/src/components/charts/`), full Khmer i18n dictionary (`app/src/lib/i18n/km/`), portable Argon2id `.zip` backups, legacy v0.1.0 migration, formula-safe CSV/XLSX/PDF/JSON exports, deterministic 7-rule offline Insights.
- **Do not assume working just because setting exists:** `auto_lock_minutes`, `backup_on_exit`, `recurring_obligation.auto_post`, and IPC-layer `AppError::Locked` are currently unwired.

### Task-to-Source-File Navigation Guide
| Development Area | Relevant Files / Modules | Important Considerations |
|---|---|---|
| Tauri host, plugins, IPC registration | `src-tauri/src/lib.rs`, `tauri.conf.json`, `capabilities/default.json` | 122 commands; no `updater` plugin; no `CloseRequested` hook yet |
| DB, migrations, triggers, indexes | `src-tauri/src/database/`, `src-tauri/migrations/0001_*.sql`, `0002_*.sql` | Never rewrite applied migrations; KHR is `minor_unit = 2` |
| Money, FX, ledger & reconciliation | `src-tauri/src/domain/{money,currency,ledger}.rs` | Zero-sum enforced in `post_entry()`; never silently fall back to `1:1` |
| Accounts, txns, splits, transfers | `src-tauri/src/domain/{accounts,transactions,transfers,categories,tags}.rs` | Optimistic `version` lock; audit trail is append-only |
| Budgets, savings, debts, periods | `src-tauri/src/domain/{periods,budgets,savings,debts}.rs` | Positive-only rollover; unallocated savings capacity check |
| Analytics, reports, insights, dashboard | `src-tauri/src/domain/{analytics,reports,insights,dashboard}.rs` | `expense` & `trends` reports lack UI tabs; `auto_post` unused |
| Imports, exports & legacy migration | `src-tauri/src/domain/{imports,exports}.rs`, `migration/legacy_v1.rs` | Formula neutralization; atomic `.tmp` rename |
| Security, App Lock & backups | `src-tauri/src/security/{keystore,applock}.rs`, `backup/service.rs` | Windows-only keyring; App Lock lacks IPC gate & idle timer |
| Shell, routing, theme, i18n, currency | `app/src/app/{router,providers,app-shell-layout}.tsx`, `app/src/lib/` | `isTauriRuntime()` splits web vs desktop; use `t()` for all UI strings |
| Custom SVG charts | `app/src/components/charts/` | No Recharts; theme driven by CSS variables |
| Landing page & 3D hero | `app/src/features/landing/` | Three.js disposal on unmount; GSAP `matchMedia` for reduced motion |
| Design tokens & UI primitives | `app/src/styles/{tokens,tailwind}.css`, `app/src/components/ui/` | Ignore unused `components/theme-toggle.tsx` |
| Dev/test/build automation | `scripts/run.ps1`, `.github/workflows/ci.yml` | Set `OPENSSL_NO_ASM=1` + Perl path for SQLCipher builds |

---

## 24. Documentation Metadata and Maintenance

| Field | Value |
|---|---|
| **Analysis Date** | `2026-12-27` |
| **Project Version** | `1.0.0` |
| **Git Branch** | `develop` (ahead of `origin/develop` by 2 commits; clean working tree prior to writing this file) |
| **Git Commit Hash** | `9a553555ac4152386690ea9db26dae6022ccd1a8` (`9a55355`, `2026-12-24 11:07:59 +0700`) |
| **Scope Inspected** | Full tracked repository (`165` frontend source files, `57` Rust source files, `2` SQL migrations, `23` existing docs, CI, scripts, tests, release bundle metadata) |
| **Verification Executed** | Static code inspection, `npm --prefix app run typecheck` (PASS), `npm --prefix app run lint` (PASS), recursive `TODO`/`FIXME` scan (0 hits), exact schema/command/file counts |
| **Not Executed / Unverified** | Vitest suite, Vite production build, `cargo fmt`, `cargo clippy`, `cargo test`, Criterion/scale benchmarks, live GUI runtime automation, and exact commit embedded in the `2026-12-24 11:06:35` release `.exe`/installers |
| **Maintenance Rule** | Update the affected sections and Feature Status Matrix whenever features, IPC commands, migrations, dependencies, or architectural invariants change. |
