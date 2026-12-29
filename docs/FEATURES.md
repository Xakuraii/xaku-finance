# XakuFinance — Complete Feature Inventory

> **Scope:** Exhaustive reference of everything **XakuFinance v1.0.0** currently contains, provides, and supports, verified directly from source code on branch `develop` (commit `9a553555ac4152386690ea9db26dae6022ccd1a8`). Contains existing functionality only.

---

## Table of Contents

- [01. Feature Overview](#01-feature-overview)
- [02. Feature Summary](#02-feature-summary)
- [03. Complete Feature Inventory](#03-complete-feature-inventory)
  - [3.1 Shell, Navigation & Platform (`SHELL`)](#31-shell-navigation--platform-shell)
  - [3.2 Multi-Currency & Precision (`CURR`)](#32-multi-currency--precision-curr)
  - [3.3 Double-Entry Ledger Core (`LEDGER`)](#33-double-entry-ledger-core-ledger)
  - [3.4 Accounts & Opening Balances (`ACCT`)](#34-accounts--opening-balances-acct)
  - [3.5 Transactions, Splits & Audit (`TXN`)](#35-transactions-splits--audit-txn)
  - [3.6 Transfers & FX Spread (`XFER`)](#36-transfers--fx-spread-xfer)
  - [3.7 Categories, Tags & Necessity (`TAXON`)](#37-categories-tags--necessity-taxon)
  - [3.8 Dashboard & Data Visualization (`DASH`)](#38-dashboard--data-visualization-dash)
  - [3.9 Budgets & Financial Periods (`BUDG`)](#39-budgets--financial-periods-budg)
  - [3.10 Savings Goals & Earmarks (`SAVE`)](#310-savings-goals--earmarks-save)
  - [3.11 Debts & Liabilities (`DEBT`)](#311-debts--liabilities-debt)
  - [3.12 Analytics, Reports & Insights (`ANLY`)](#312-analytics-reports--insights-anly)
  - [3.13 Notifications & Reminders (`NOTIF`)](#313-notifications--reminders-notif)
  - [3.14 Import, Export & Legacy Migration (`IO`)](#314-import-export--legacy-migration-io)
  - [3.15 Security, Backup, Privacy & Diagnostics (`SEC`)](#315-security-backup-privacy--diagnostics-sec)
  - [3.16 Visual Design, Theme, i18n, Motion & Web Landing (`UIWEB`)](#316-visual-design-theme-i18n-motion--web-landing-uiweb)
- [04. Feature Status Matrix](#04-feature-status-matrix)
- [05. Feature Relationships and Dependencies](#05-feature-relationships-and-dependencies)
- [06. Feature Availability and Configuration](#06-feature-availability-and-configuration)
- [07. Feature Implementation Reference](#07-feature-implementation-reference)
- [08. Documentation Metadata](#08-documentation-metadata)

---

## 01. Feature Overview

| Attribute | Value |
|---|---|
| **Project Name** | XakuFinance (`v1.0.0`) |
| **Project Type** | Hybrid — Local-first Windows desktop personal finance application (Tauri 2 + Rust + SQLCipher 4 + React 19) **and** dual-mode browser marketing/download showcase sharing `app/` |
| **Supported Platforms** | Windows 10 / 11 x64 (`x86_64-pc-windows-msvc`) for desktop vault; modern web browsers for landing & download showcase |
| **Primary Purpose** | Offline, zero-telemetry personal finance tracking with immutable double-entry accounting, multi-currency USD/KHR support, budgeting, savings earmarks, debt payoff modeling, encrypted backups, and reporting |
| **Feature Categories** | 16 modules |
| **Total Main Features** | 67 |
| **Total Sub-features** | 163 |
| **Implementation Status Summary** | **61 Implemented**, **6 Partial** (`ANLY-004`, `ANLY-006`, `IO-001`, `SEC-002`, `SEC-003`, `SEC-004`) |

*(Note: Individual unwired sub-features/fields inside Partial features—such as `auto_post`, `auto_lock_minutes`, `AppError::Locked`, and `backup_on_exit`—are explicitly tagged inside §03 and §04. Unused/superseded code such as `app/src/components/theme-toggle.tsx` is also noted.)*

---

## 02. Feature Summary

| Module / Category | Description | Features | Sub-features |
|---|---|---:|---:|
| **Shell, Navigation & Platform (`SHELL`)** | Dual-mode runtime routing, single-instance windowing, sidebar/drawer, header utilities, `Ctrl+K` palette, startup bootstrap | 6 | 17 |
| **Multi-Currency & Precision (`CURR`)** | Configurable ISO currencies, persisted historical FX rates, `USD`/`Dual`/`KHR` display switcher, exact `i64` minor-unit math | 4 | 10 |
| **Double-Entry Ledger Core (`LEDGER`)** | System/entity ledger accounts, balanced journal posting, immutability triggers, reversals, 5-invariant reconciliation | 4 | 8 |
| **Accounts & Opening Balances (`ACCT`)** | 7 account types, ledger-derived balances, liability-safe opening balances, archiving/restoration, allocation chart | 4 | 9 |
| **Transactions, Splits & Audit (`TXN`)** | Keyset virtualized register, multi-filter search & CSV export, optimistic-locked editing, splits, status lifecycle, audit trail | 5 | 13 |
| **Transfers & FX Spread (`XFER`)** | Same-currency & cross-currency atomic transfers, `fx_clearing`, spread fees/gains, transfer history & reversal archival | 3 | 6 |
| **Categories, Tags & Necessity (`TAXON`)** | Hierarchical categories with ledger-synced reassignment archive, custom tags, 4-tier necessity analytics | 3 | 7 |
| **Dashboard & Data Visualization (`DASH`)** | 9-widget single-IPC dashboard, period switcher, customizable layout persistence, 9 custom SVG charts | 3 | 8 |
| **Budgets & Financial Periods (`BUDG`)** | Timezone-aware calendar/custom periods, category-tree budgets, positive-only rollover, period closing, per-currency overview | 3 | 8 |
| **Savings Goals & Earmarks (`SAVE`)** | Linked-account & virtual earmark goals, unallocated capacity enforcement, contribution log, projections | 3 | 6 |
| **Debts & Liabilities (`DEBT`)** | 6 liability types, principal/interest/fee split repayments, accrued interest log, deterministic amortization curves | 4 | 8 |
| **Analytics, Reports & Insights (`ANLY`)** | Net Worth snapshot cache, Safe-to-Spend, Daily Allowance, recurring obligations, Emergency Fund, reports, Smart Insights | 6 | 15 |
| **Notifications & Reminders (`NOTIF`)** | Deduplicated rule evaluator, in-app bell/drawer, native OS push with quiet hours, locked security preferences | 3 | 7 |
| **Import, Export & Legacy Migration (`IO`)** | Tabular preview & column mapping, staging & duplicate review, formula-safe CSV/XLSX/PDF/JSON export, v0.1.0 migration | 4 | 10 |
| **Security, Backup, Privacy & Diagnostics (`SEC`)** | SQLCipher + Windows keyring, optional Argon2id App Lock, portable `.zip` backups, scheduled backups, reset, diagnostics | 6 | 16 |
| **Visual Design, Theme, i18n, Motion & Web (`UIWEB`)** | Obsidian/Gold & Alabaster tokens, circular theme transition, EN/KM i18n, reduced-motion primitives, landing page, Three.js/GSAP | 6 | 15 |
| **Total** | **All existing modules** | **67** | **163** |

---

## 03. Complete Feature Inventory

### 3.1 Shell, Navigation & Platform (`SHELL`)

#### `SHELL-001` — Dual-Mode Runtime Entry & Routing
- **Status:** Implemented
- **Description:** Detects whether the frontend is executing inside Tauri WebView2 or a standard browser and serves the corresponding application mode from the same build.
- **Sub-features:**
  - `SHELL-001.1` **Desktop entry redirect:** Inside Tauri (`isTauriRuntime()`), `/` redirects to `/app/dashboard` and `/app/*` renders `AppShellLayout`.
  - `SHELL-001.2` **Browser landing & download gate:** In browsers, `/`, `/download`, and `/landing` render `LandingPage`; `/welcome` redirects to `/`; `/app/*` renders `DesktopEntry` prompting the user to download/open the desktop app.
  - `SHELL-001.3` **Lazy route loading & error boundary:** All route views load via `React.lazy()` with a `PageLoader` spinner; `RouteErrorFallback` displays error status/message with `Reload View` and `Back to Dashboard` actions. Shortcut paths (`/dashboard`, `/accounts`, `/transactions`, `/budgets`, `/savings`, `/debts`, `/emergency-fund`, `/analytics`, `/settings`) redirect to `/app/*`.
- **Implementation references:** `app/src/app/router.tsx`, `app/src/lib/ipc/client.ts`.
- **Platform availability:** Desktop (Tauri) and Web (browser).

#### `SHELL-002` — Single-Instance Window & Window-State Persistence
- **Status:** Implemented
- **Description:** Manages native desktop window lifecycle and ensures only one running instance exists.
- **Sub-features:**
  - `SHELL-002.1` **Single-instance focus:** `tauri-plugin-single-instance` intercepts duplicate launches, unminimizes the existing `"main"` window, and brings it to focus.
  - `SHELL-002.2` **Geometry persistence:** `tauri-plugin-window-state` persists and restores window position, dimensions (default `1360×860`, minimum `960×640`), and maximized state.
- **Implementation references:** `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`.
- **Platform availability:** Desktop only (Windows x64 verified).

#### `SHELL-003` — Collapsible Sidebar & Mobile Navigation Drawer
- **Status:** Implemented
- **Description:** Primary workspace navigation organizing routes into 3 labeled groups plus Settings.
- **Sub-features:**
  - `SHELL-003.1` **Grouped navigation rail:** Groups routes under `Overview` (`Dashboard`, `Analytics`), `Finance` (`Accounts`, `Transactions`), `Planning` (`Budgets`, `Savings`, `Debts`, `Emergency`), plus bottom link to `Settings`.
  - `SHELL-003.2` **Collapsed desktop mode:** Toggles sidebar between expanded labeled view and compact icon-only rail.
  - `SHELL-003.3` **Responsive mobile drawer:** Opens/closes slide-over navigation menu with `LanguageSwitcher` on narrow screens; focuses `<main id="workspace-content">` and scrolls to top on route transitions.
- **Implementation references:** `app/src/app/app-shell-layout.tsx`.

#### `SHELL-004` — Header Utility Bar
- **Status:** Implemented
- **Description:** Persistent sticky top bar exposing global display controls, quick entry, alerts, and workspace health.
- **Sub-features:**
  - `SHELL-004.1` **Display currency & FX rate popover:** Switches between `USD`, `BOTH` (Dual), and `KHR`; opens inline `USD → KHR Rate` editor with quick presets (`4000`, `4050`, `4100`, `4150`) and `Reset (4,100)` button. Preserves previous display rate if saving fails.
  - `SHELL-004.2` **Global actions & indicators:** Provides `Record` CTA (opens `CreateTransactionDrawer`), `NotificationBell`, `LanguageSwitcher`, `AnimatedThemeToggler`, and `Lock` button (only visible when App Lock is enabled).
  - `SHELL-004.3` **Ledger integrity warning badge:** Runs `reconcileLedger()` in background (stale time `30s`) and displays a `"Review ledger"` alert link to `/app/settings` whenever `balanced === false`.
- **Implementation references:** `app/src/app/app-shell-layout.tsx`.

#### `SHELL-005` — Quick-Jump Command Palette (`Ctrl+K` / `Cmd+K`)
- **Status:** Implemented
- **Description:** Keyboard-driven modal launcher for navigating views and triggering global actions.
- **Sub-features:**
  - `SHELL-005.1` **Case-insensitive search:** Filters across localized titles, subtitles, and bilingual keyword metadata.
  - `SHELL-005.2` **Keyboard navigation:** Supports `Ctrl+K` / `Cmd+K` toggle, `ArrowUp`/`ArrowDown` selection, `Enter` execution, and `Esc` close with focus restored to the trigger button.
  - `SHELL-005.3` **Quick actions:** Launches `Record New Transaction`, `Import Bank Statement CSV`, and `Manage Categories & Tags` directly from any route.
- **Implementation references:** `app/src/app/app-shell-layout.tsx`.

#### `SHELL-006` — Automatic Workspace Bootstrap & Startup Hooks
- **Status:** Implemented
- **Description:** Initializes a ready-to-use local workspace on first launch without requiring account registration and runs maintenance hooks after unlock.
- **Sub-features:**
  - `SHELL-006.1` **First-run seeding:** Creates `"Personal Workspace"` (`USD`, `en-US`, `UTC`, `dark`, `week_start = 1`), default 9-widget layout, 16 system categories, 6 notification preferences, and system ledger accounts for all active currencies.
  - `SHELL-006.2` **Launch notification evaluation:** After unlock (`isReady`), calls `evaluateNotifications()`, invalidates unread counts, requests OS notification permission if needed, and pushes the latest unread notification.
  - `SHELL-006.3` **Launch scheduled backup check:** After unlock, calls `runScheduledBackupIfDue()` and invalidates backup queries if an automatic archive was created.
- **Validation:** `initialize_workspace` validates 3-letter uppercase ISO currency existing and active in `ref_currency`, `theme` in `light|dark|system`, `week_start` in `1..=7`, and valid IANA timezone via `chrono-tz`.
- **Implementation references:** `src-tauri/src/lib.rs`, `src-tauri/src/database/connection.rs`, `src-tauri/src/commands/system.rs`, `app/src/app/app-shell-layout.tsx`, `app/src/lib/workspace-context.tsx`.

---

### 3.2 Multi-Currency & Precision (`CURR`)

#### `CURR-001` — Configurable ISO-4217 Currency Registry
- **Status:** Implemented
- **Description:** Maintains supported currencies and decimal precision (`minor_unit` `0..=4`) in `ref_currency`.
- **Sub-features:**
  - `CURR-001.1` **Default seeded currencies:** Seeds `USD` (`United States Dollar`, `$`, `minor_unit = 2`, active) and `KHR` (`Cambodian Riel`, `៛`, `minor_unit = 2`, active).
  - `CURR-001.2` **Custom currency upsert:** `upsert_currency` validates 3 uppercase ASCII letters, non-empty name/symbol, and `minor_unit` in `0..=4`; automatically provisions system ledger accounts when `is_active = true`.
- **Existing limitation:** `0001_initial_schema.sql` seeds `KHR` with `minor_unit = 2`, whereas `currency-context.tsx::formatKhr()`, `savings-page.tsx`, `debts-page.tsx`, and `landing-data.ts` treat KHR display as `0` decimal places.
- **Implementation references:** `src-tauri/src/domain/currency.rs`, `src-tauri/src/commands/currency.rs`, `src-tauri/migrations/0001_initial_schema.sql`.

#### `CURR-002` — Historical Exchange Rate Storage & Lookup
- **Status:** Implemented
- **Description:** Persists positive exact `Decimal` exchange rates locally for multi-currency reporting and transfer tracking.
- **Sub-features:**
  - `CURR-002.1` **Rate upsert:** Unique index on `(base_code, quote_code, effective_date, source)` with `source` in `manual | provider | transfer`, rejecting identical base/quote currencies and rates outside `(0, 10^10)` or exceeding 10 decimal places.
  - `CURR-002.2` **Direct & inverse date lookup:** `get_exchange_rate()` resolves the latest rate on or before `as_of`; if missing directly, computes `1 / rate` rounded to 10 decimal places.
  - `CURR-002.3` **Explicit missing-rate behavior:** Returns `None` when no rate exists rather than silently substituting `1:1`.
- **Implementation references:** `src-tauri/src/domain/currency.rs`, `src-tauri/src/commands/currency.rs`.

#### `CURR-003` — Global Display Currency Mode (`USD` / `Dual` / `KHR`)
- **Status:** Implemented
- **Description:** Client-side display preference rendering native and converted monetary readouts simultaneously or individually across the UI.
- **Sub-features:**
  - `CURR-003.1` **Persisted preference & FX sync:** Stores `xaku_currency_mode` (default `BOTH`) and `xaku_usd_khr_rate` (default `4100`) in `localStorage`; fetches latest `USD → KHR` rate from `list_exchange_rates` on mount inside Tauri.
  - `CURR-003.2` **`MoneyDisplay` component:** Formats USD/KHR amounts with primary value + secondary pill badge in `BOTH` and `KHR` modes, or native-only (plus `≈ $` hint on KHR rows) in `USD` mode.
- **Existing limitation:** Client-side display conversions in `currency-context.tsx` use JavaScript `parseFloat` and floating-point `*` / `/` for rendering only; authoritative storage and calculations remain in Rust `i64`/`rust_decimal`.
- **Implementation references:** `app/src/lib/currency-context.tsx`, `app/src/components/money.tsx`.

#### `CURR-004` — Exact Integer Minor-Unit Monetary Engine
- **Status:** Implemented
- **Description:** Core Rust monetary arithmetic library backing all persisted amounts.
- **Sub-features:**
  - `CURR-004.1` **Strict decimal parsing:** `parse_money()` accepts plain decimal strings, rejects empty input, scientific notation (`e`/`E`), `,`, `$`, `៛`, `_`, excess fractional digits, and magnitudes `> 10^15`.
  - `CURR-004.2` **Exact FX conversion:** `convert_money()` converts via `rust_decimal` using `RoundingStrategy::MidpointAwayFromZero` (`ROUND_HALF_UP`).
  - `CURR-004.3` **Overflow-safe arithmetic & formatting:** `checked_add_minor()`, `checked_sub_minor()`, and `format_money()` prevent silent integer wraparound and preserve exact zero-padded minor digits.
- **Implementation references:** `src-tauri/src/domain/money.rs`, `app/src/lib/money.ts`.

---

### 3.3 Double-Entry Ledger Core (`LEDGER`)

#### `LEDGER-001` — Automated System & Entity Ledger Accounts
- **Status:** Implemented
- **Description:** Maintains internal double-entry accounts separated from user-facing wallets.
- **Sub-features:**
  - `LEDGER-001.1` **System accounts per currency:** Idempotently provisions `equity:opening_balance:{C}`, `equity:adjustment:{C}`, `fx_clearing:{C}`, and `fx_gain_loss:{C}` with `is_system = 1`.
  - `LEDGER-001.2` **Entity accounts:** Lazily creates asset/liability ledger accounts linked to `account` (`owner_type = 'account'`), income/expense ledger accounts per `(category, currency)`, and dedicated liability ledger accounts.
- **Implementation references:** `src-tauri/src/domain/ledger.rs`.

#### `LEDGER-002` — Balanced Journal Posting Engine
- **Status:** Implemented
- **Description:** Posts immutable multi-leg journal entries inside caller-managed SQLite transactions.
- **Sub-features:**
  - `LEDGER-002.1` **Per-currency zero-sum & currency-match validation:** Rejects empty postings, zero `amount_minor`, posting currency differing from its `ledger_account`, and any `status = 'posted'` entry whose per-currency `i128` sum is non-zero.
  - `LEDGER-002.2` **Monotonic `ledger_seq`:** Atomically increments `workspace.ledger_seq` on every inserted journal entry (`UNIQUE CHECK (ledger_seq > 0)`).
- **Existing limitation:** Zero-sum balancing is enforced in Rust (`post_entry`) and audited by `reconcile_ledger`, not by a SQLite trigger.
- **Implementation references:** `src-tauri/src/domain/ledger.rs`.

#### `LEDGER-003` — Immutability Triggers & Reversal-Based Mutations
- **Status:** Implemented
- **Description:** Preserves tamper-evident accounting history through database triggers and negated reversal postings.
- **Sub-features:**
  - `LEDGER-003.1` **7 SQLite integrity triggers:** Rejects `DELETE` on posted/reversed `journal_entry`, `UPDATE` on posted/reversed `journal_entry` (except transitioning `posted → reversed` with `reversed_by_entry_id`), `UPDATE`/`DELETE` on `posting`, `UPDATE`/`DELETE` on `txn_transaction_audit`, and `INSERT` on `posting` with mismatched `currency_code`.
  - `LEDGER-003.2` **Atomic entry reversal:** `reverse_entry()` reads original postings, negates every `amount_minor` with checked negation, posts a new `entry_type = 'reversal'` entry referencing `reverses_entry_id`, and links the original via `reversed_by_entry_id`.
- **Implementation references:** `src-tauri/migrations/0001_initial_schema.sql`, `src-tauri/src/domain/ledger.rs`.

#### `LEDGER-004` — Ledger Reconciliation Engine
- **Status:** Implemented
- **Description:** Audits the entire database for double-entry or linkage drift.
- **Sub-features:**
  - `LEDGER-004.1` **5 invariant checks:** Verifies (1) zero-sum per posted/reversed entry & currency, (2) posting currency == ledger account currency, (3) reversed entries net to zero with their reversal pair, (4) split sums == parent `amount_minor`, and (5) completed non-archived transactions link to a `posted` entry while pending/cancelled/archived ones do not.
  - `LEDGER-004.2` **UI & diagnostic integration:** Exposed via `reconcile_ledger` IPC command, header warning badge, Settings Workspace card, Storage Diagnostics, Smart Insights, and Backup/Migration verification gates.
- **Implementation references:** `src-tauri/src/domain/ledger.rs`, `src-tauri/src/commands/transactions.rs`.

---

### 3.4 Accounts & Opening Balances (`ACCT`)

#### `ACCT-001` — Multi-Type Account Management
- **Status:** Implemented
- **Description:** Manages user asset and liability accounts across 7 types.
- **Sub-features:**
  - `ACCT-001.1` **Types & rules:** Supports `checking`, `savings`, `cash`, `ewallet`, `credit_card`, `investment`, and `other`, with `nature` (`asset` | `liability`), `is_spendable`, `allows_negative_balance`, `display_order`, `opened_on`, and `description`. DB `CHECK` forces `savings` to `is_spendable = 0` and `credit_card` to `nature = 'liability'`.
  - `ACCT-001.2` **Case-insensitive active uniqueness:** Partial unique index prevents duplicate `lower(name)` among non-archived accounts.
  - `ACCT-001.3` **Metadata editing:** `EditAccountDialog` updates name, description, spendable flag, negative-balance flag, and order without mutating currency or historical postings.
- **Implementation references:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/create-account-dialog.tsx`, `account-actions-dialogs.tsx`.

#### `ACCT-002` — Ledger-Derived Balances & Allocation Strip
- **Status:** Implemented
- **Description:** Displays real-time balances computed strictly from ledger postings (no stored `balance` column).
- **Sub-features:**
  - `ACCT-002.1` **Batched balance queries:** `list_accounts()` and `get_account()` compute balances using an index-only fast path on `posting` when zero `pending`/`cancelled` journal entries exist.
  - `ACCT-002.2` **Account Directory & ranked chart:** `StatementSheet` summarizes active/spendable/excluded counts and renders per-currency `RankedHorizontalBarChart` breakdowns without mixing currencies.
- **Implementation references:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/statement-sheet.tsx`.

#### `ACCT-003` — Opening Balances
- **Status:** Implemented
- **Description:** Records a single initial balance journal entry for an account as of a specified date.
- **Sub-features:**
  - `ACCT-003.1` **Single-entry constraint:** Enforced by `UNIQUE(account_id)` on `opening_balance`.
  - `ACCT-003.2` **Liability sign handling:** Credits (`-`) liability accounts when given a positive opening balance owed, balancing against `equity:opening_balance:{C}`.
- **Implementation references:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/account-actions-dialogs.tsx`.

#### `ACCT-004` — Account Archiving & Restoration
- **Status:** Implemented
- **Description:** Soft-archives unused accounts while keeping historical postings intact.
- **Sub-features:**
  - `ACCT-004.1` **Archive with reason:** `ArchiveAccountDialog` sets `is_archived = 1`, `archived_at`, and optional `archive_reason`.
  - `ACCT-004.2` **Restore:** `restore_account` restores archived accounts visible via the `Show Archived` checkbox toggle.
- **Implementation references:** `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/components/archive-account-dialog.tsx`, `statement-sheet.tsx`.

---

### 3.5 Transactions, Splits & Audit (`TXN`)

#### `TXN-001` — Keyset-Paginated Virtualized Transaction Register
- **Status:** Implemented
- **Description:** High-scale ledger table supporting large transaction histories smoothly.
- **Sub-features:**
  - `TXN-001.1` **Keyset cursor pagination:** Queries ordered by `(occurred_on DESC, created_at DESC, id)` with batched split and tag hydration (zero N+1).
  - `TXN-001.2` **Virtualized rendering:** `TransactionsTable` uses `@tanstack/react-virtual` (`ROW_HEIGHT_PX = 56`, `overscan: 10`, `ResizeObserver`) inside a `max-h-[620px]` scroll container with sticky headers.
- **Implementation references:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/transactions-table.tsx`, `transactions-page.tsx`.

#### `TXN-002` — Multi-Filter Search & Filtered Register Export
- **Status:** Implemented
- **Description:** Filters transactions across multiple dimensions and exports the matching set.
- **Sub-features:**
  - `TXN-002.1` **Faceted filters:** Filters by `account_id`, `category_id`, `status`, `from`/`to` dates (validates `from <= to`), and `include_archived`.
  - `TXN-002.2` **Deferred free-text search:** Uses React `useDeferredValue` on search query `q` with active filter count badge and `Clear filters` control.
  - `TXN-002.3` **Filtered multi-page CSV export:** Exports every keyset page matching active register filters via native Save dialog and exposes quick `openPath`/`revealItemInDir` feedback.
- **Implementation references:** `app/src/features/transactions/pages/transactions-page.tsx`, `src-tauri/src/domain/exports.rs`.

#### `TXN-003` — Income & Expense Creation and Optimistic-Locked Editing
- **Status:** Implemented
- **Description:** Full create/update workflow for standard income and expense transactions.
- **Sub-features:**
  - `TXN-003.1` **Create drawer:** `CreateTransactionDrawer` supports account, type (`income`/`expense`), amount, date, title, merchant, notes, category or splits, necessity tier, status, and tags. Also accessible via `/app/transactions?action=new`.
  - `TXN-003.2` **Optimistic `version` locking:** `update_transaction()` rejects stale edits when `version` mismatches and blocks direct editing of archived or non-income/expense transactions.
  - `TXN-003.3` **Reusable transactional helper:** `create_transaction_in_tx()` allows batch importers to insert and post inside a single caller-managed SQLite transaction.
- **Implementation references:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/create-transaction-drawer.tsx`.

#### `TXN-004` — Multi-Category Transaction Splits
- **Status:** Implemented
- **Description:** Splits a single transaction amount across multiple categories in the same currency.
- **Sub-features:**
  - `TXN-004.1` **Split editor UI:** `SplitEditor` lets users add/remove split rows with category, amount, and memo while displaying remaining unallocated balance.
  - `TXN-004.2` **Exact sum validation:** DB enforces `CHECK (is_split = 0 OR category_id IS NULL)`; Rust validates `SUM(splits.amount_minor) == parent.amount_minor` on create and edit.
- **Implementation references:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/split-editor.tsx`.

#### `TXN-005` — Status Lifecycle, Reversal Archive/Restore & Audit History
- **Status:** Implemented
- **Description:** Governs posting semantics and preserves every historical edit.
- **Sub-features:**
  - `TXN-005.1` **Status semantics:** Only `completed` non-archived transactions post to the ledger; `pending` and `cancelled` never affect balances.
  - `TXN-005.2` **Reversal-based archive & restore:** Archiving reverses the linked journal entry; restoring re-posts it when `status = 'completed'`.
  - `TXN-005.3` **Append-only audit trail:** `TransactionAuditDrawer` renders every revision (`revision`, `reason`, `changed_fields`, `before_json`, `after_json`, timestamp) stored in trigger-protected `txn_transaction_audit`.
- **Implementation references:** `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/components/transaction-audit-drawer.tsx`.

---

### 3.6 Transfers & FX Spread (`XFER`)

#### `XFER-001` — Same-Currency Atomic Transfers
- **Status:** Implemented
- **Description:** Moves funds between two distinct accounts in the same currency without affecting income or expense totals.
- **Sub-features:**
  - `XFER-001.1` **Account & balance rules:** Enforces `CHECK (source_account_id <> destination_account_id)` and checks `allows_negative_balance` on source account.
  - `XFER-001.2` **Optional transfer fee:** Posts optional `transfer_fee_minor` to a designated expense category (`Transfer Fees`).
- **Implementation references:** `src-tauri/src/domain/transfers.rs`, `app/src/features/transfers/components/transfer-dialog.tsx`.

#### `XFER-002` — Cross-Currency FX Transfers
- **Status:** Implemented
- **Description:** Executes atomic transfers between accounts denominated in different currencies (e.g., `USD → KHR`).
- **Sub-features:**
  - `XFER-002.1` **`fx_clearing` routing:** Balances each currency leg independently through `fx_clearing:{C}`, records effective `rate` and optional `reference_rate`, and persists transfer FX rate metadata.
  - `XFER-002.2` **Explicit spread fees & FX gains:** Posts `conversion_fee_minor` (expense) or FX gain/loss so residuals are never silently discarded.
- **Implementation references:** `src-tauri/src/domain/transfers.rs`, `app/src/features/transfers/components/transfer-dialog.tsx`.

#### `XFER-003` — Transfer History & Reversal Archival
- **Status:** Implemented
- **Description:** Lists historical transfers and reverses them safely when archived.
- **Sub-features:**
  - `XFER-003.1` **Transfer history dialog:** `TransferHistoryDialog` lists source/destination briefs, amounts, FX rate, fees, and archive status.
  - `XFER-003.2` **Archive by reversal:** `archive_transfer()` resolves `transfer.id` → `transaction_id` and reverses the linked journal entry atomically.
- **Implementation references:** `src-tauri/src/domain/transfers.rs`, `app/src/features/accounts/components/account-actions-dialogs.tsx`.

---

### 3.7 Categories, Tags & Necessity (`TAXON`)

#### `TAXON-001` — Hierarchical Income & Expense Categories
- **Status:** Implemented
- **Description:** Organizes income and expense transactions into parent/child category trees.
- **Sub-features:**
  - `TAXON-001.1` **Tree metadata:** Supports `kind` (`expense` | `income`), `parent_id` (self-reference prohibited), `icon`, `color`, `is_system`, and `sort_order`.
  - `TAXON-001.2` **CRUD & uniqueness:** Unique index on `(kind, lower(name), COALESCE(parent_id, ''))`, managed through `CategoryTagManagerDialog`.
  - `TAXON-001.3` **Atomic archive with reassignment:** `archive_category()` optionally reassigns existing transactions, splits, **and** ledger category postings atomically to `reassign_to_category_id`.
- **Implementation references:** `src-tauri/src/domain/categories.rs`, `app/src/features/categories/components/category-tag-manager-dialog.tsx`.

#### `TAXON-002` — Custom Tag Management
- **Status:** Implemented
- **Description:** Flexible many-to-many labeling for transactions.
- **Sub-features:**
  - `TAXON-002.1` **Tag CRUD:** Creates/updates custom tags with case-insensitive unique names and optional colors.
  - `TAXON-002.2` **Delete protection:** `delete_tag()` protects referenced tags from deletion.
- **Implementation references:** `src-tauri/src/domain/tags.rs`, `app/src/features/categories/components/category-tag-manager-dialog.tsx`.

#### `TAXON-003` — Necessity Classification & Tag Spending Analytics
- **Status:** Implemented
- **Description:** Evaluates spending by optional tags and necessity tiers.
- **Sub-features:**
  - `TAXON-003.1` **Necessity tiers:** Optional enum on transactions: `essential`, `important`, `lifestyle`, `unplanned`.
  - `TAXON-003.2` **Multi-currency tag analytics:** `get_tag_analytics()` defaults to `workspace.reporting_currency_code`, converts foreign currencies via recorded FX rates, and isolates unconverted amounts. Displayed in `SpendingByTagCard` across `Last 30 Days`, `This Month`, and `All Time`.
- **Implementation references:** `src-tauri/src/domain/tags.rs`, `app/src/features/analytics/components/spending-by-tag-card.tsx`, `app/src/features/analytics/pages/analytics-page.tsx`.

---

### 3.8 Dashboard & Data Visualization (`DASH`)

#### `DASH-001` — Single-Round-Trip 9-Widget Dashboard
- **Status:** Implemented
- **Description:** Primary desktop landing screen assembling all financial summaries in one IPC call (`get_dashboard`).
- **Sub-features:**
  - `DASH-001.1` **9 built-in widgets:** `total_balance`, `net_worth`, `safe_to_spend`, `daily_allowance`, `cash_flow`, `budget_overview`, `savings_progress`, `recent_transactions` (strictly excluding archived rows), and `spending_by_category`.
  - `DASH-001.2` **First-account onboarding state:** Guides new users with no accounts to `/app/accounts?action=new`.
  - `DASH-001.3` **Period & Cash Flow view switchers:** Switches between `current`, `current_month`, `last_30_days`, `last_90_days`, and `ytd` using `keepPreviousData`; Cash Flow widget toggles between `forecast`, `trend`, and `breakdown`.
- **Implementation references:** `src-tauri/src/domain/dashboard.rs`, `app/src/features/dashboard/pages/dashboard-page.tsx`.

#### `DASH-002` — Customizable Dashboard Widget Layout
- **Status:** Implemented
- **Description:** Lets users personalize which widgets appear and in what order.
- **Sub-features:**
  - `DASH-002.1` **Toggle & reorder persistence:** `DashboardLayoutDialog` enables/disables widgets and moves them up/down, saving JSON array + incremented `version` in `dashboard_layout`.
  - `DASH-002.2` **Reset layout:** Restores all 9 default widgets in canonical order via `reset_dashboard_layout`.
- **Implementation references:** `app/src/features/dashboard/components/dashboard-layout-dialog.tsx`, `src-tauri/src/domain/dashboard.rs`.

#### `DASH-003` — Custom Zero-Dependency SVG Chart Suite
- **Status:** Implemented
- **Description:** In-house responsive SVG chart library requiring no third-party charting packages.
- **Sub-features:**
  - `DASH-003.1` **9 chart components:** `CashFlowForecastChart`, `FinancialLineAreaChart`, `GroupedBarChart`, `DivergingBarChart`, `WaterfallChart`, `RankedHorizontalBarChart`, `FinancialDonutChart`, `StackedComparisonBar`, and `KpiSparkline`.
  - `DASH-003.2` **`ChartCard` wrapper:** Standardized header, legend/action slots, empty states, and tooltip layout.
  - `DASH-003.3` **Theme-aware accessible palette:** `chart-theme.ts` maps `--chart-1`..`--chart-8`, `--chart-income`, `--chart-expense`, gridlines, axes, and tooltips to deuteranopia-conscious light/dark CSS tokens.
- **Implementation references:** `app/src/components/charts/*.tsx`, `app/src/styles/tokens.css`.

---

### 3.9 Budgets & Financial Periods (`BUDG`)

#### `BUDG-001` — Timezone-Aware Financial Periods
- **Status:** Implemented
- **Description:** Computes inclusive `[start, end]` boundaries in the workspace's IANA timezone.
- **Sub-features:**
  - `BUDG-001.1` **Period kinds:** Supports `calendar_month` (leap-year aware), `calendar_week` (respecting `week_start` `1..=7`), `calendar_year`, and `custom`.
  - `BUDG-001.2` **Custom period management:** `financial_period` stores reusable custom ranges validated `end_date >= start_date`.
- **Implementation references:** `src-tauri/src/domain/periods.rs`, `src-tauri/src/domain/budgets.rs`.

#### `BUDG-002` — Category-Tree Budgets & Thresholds
- **Status:** Implemented
- **Description:** Enforces single-currency spending limits per category hierarchy.
- **Sub-features:**
  - `BUDG-002.1` **Descendant & split aggregation:** Sums completed non-archived expenses across the target category and all child/descendant categories, covering both standard and split transactions.
  - `BUDG-002.2` **Health thresholds & flexibility:** Evaluates `warn_at_percent` (default `80.00`) and `alert_at_percent` (default `100.00`), plus `is_flexible` flag.
  - `BUDG-002.3` **Budget archiving:** Soft-archives inactive budgets while preserving historical `budget_period` snapshots.
- **Implementation references:** `src-tauri/src/domain/budgets.rs`, `app/src/features/budgets/components/{budget-card,budget-list,create-budget-dialog}.tsx`.

#### `BUDG-003` — Positive-Only Rollover, Period Closing & Overview
- **Status:** Implemented
- **Description:** Carries unused budget capacity forward without propagating deficits and summarizes active budgets safely.
- **Sub-features:**
  - `BUDG-003.1` **Positive rollover & cap:** Carries forward only unspent positive remainders (`rollover_out_minor >= 0`), optionally capped by `rollover_cap_minor`, with audit row in `budget_rollover`.
  - `BUDG-003.2` **Period closing:** `close_budget_period()` transitions elapsed periods from `open` to `closed` with `computed_at` timestamp.
  - `BUDG-003.3` **Single-currency overview:** `get_budget_overview()` aggregates budgets strictly per currency without mixing `USD` and `KHR`.
- **Implementation references:** `src-tauri/src/domain/budgets.rs`, `app/src/features/budgets/pages/budgets-page.tsx`.

---

### 3.10 Savings Goals & Earmarks (`SAVE`)

#### `SAVE-001` — Linked-Account & Virtual Earmark Goals
- **Status:** Implemented
- **Description:** Supports saving toward target amounts using either dedicated accounts or virtual reserves inside spendable accounts.
- **Sub-features:**
  - `SAVE-001.1` **Allocation strategies & statuses:** `linked_account` (DB `CHECK` requires `linked_account_id`) and `earmark`; statuses `active`, `achieved`, `paused`, `archived`.
  - `SAVE-001.2` **Goal lifecycle UI:** Create, edit, archive (with `ConfirmDialog`), and restore goals, filtered via `Active` / `Archived` segmented control.
- **Implementation references:** `src-tauri/src/domain/savings.rs`, `app/src/features/savings/pages/savings-page.tsx`, `app/src/features/savings/components/{create-goal-dialog,edit-goal-dialog,savings-goal-card}.tsx`.

#### `SAVE-002` — Unallocated Capacity Cap & Contribution Ledger
- **Status:** Implemented
- **Description:** Prevents double-counting or over-allocating account funds across multiple savings goals.
- **Sub-features:**
  - `SAVE-002.1` **Capacity enforcement:** `account_unallocated_capacity()` computes `balance - pending_outflows - SUM(allocated_minor)` and rejects allocations exceeding available cash.
  - `SAVE-002.2` **Contribution kinds:** Records `transfer_in` (must link `transfer_transaction_id`, `> 0`), `earmark`, `adjustment`, and `withdrawal` (`< 0`) in `savings_contribution` and updates `savings_allocation`.
- **Implementation references:** `src-tauri/src/domain/savings.rs`, `app/src/features/savings/components/contribute-dialog.tsx`.

#### `SAVE-003` — Savings Goal Projections & KPI Summary
- **Status:** Implemented
- **Description:** Calculates required savings pacing and displays per-currency goal totals.
- **Sub-features:**
  - `SAVE-003.1` **Projection card:** `GoalProjectionCard` fetches `get_savings_projection()` to display target pacing and completion outlook.
  - `SAVE-003.2` **KPI strip:** Shows total saved, total target, overall funded %, and earmark vs dedicated goal breakdown for the selected display currency.
- **Existing limitation:** `savings-page.tsx` formats KHR KPI totals with `minorUnit = 0` (`primaryCurrency === "KHR" ? 0 : 2`), diverging from the DB seed `minor_unit = 2`.
- **Implementation references:** `app/src/features/savings/components/goal-projection-card.tsx`, `app/src/features/savings/pages/savings-page.tsx`.

---

### 3.11 Debts & Liabilities (`DEBT`)

#### `DEBT-001` — Liability Tracking & Dedicated Ledger Provisioning
- **Status:** Implemented
- **Description:** Tracks loans and credit obligations linked to dedicated double-entry liability ledger accounts.
- **Sub-features:**
  - `DEBT-001.1` **Liability types & interest models:** Supports `personal_loan`, `student_loan`, `credit_card`, `mortgage`, `family_loan`, `other`; `interest_type` in `none | simple | compound` (`CHECK` requires `interest_rate` when not `none`); `due_day` (`1..=31`), `next_due_date`, lender, and notes.
  - `DEBT-001.2` **Archive/restore & KPI strip:** Soft-archives paid/inactive liabilities and shows total outstanding, principal repaid %, and active vs paid-off counts.
- **Existing limitation:** `debts-page.tsx` hardcodes `minorUnit = 0` for KHR KPI totals (DB seeds `minor_unit = 2`).
- **Implementation references:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/pages/debts-page.tsx`, `app/src/features/debts/components/{create-debt-dialog,debt-card,debt-actions-dialogs}.tsx`.

#### `DEBT-002` — Principal / Interest / Fee Split Repayments
- **Status:** Implemented
- **Description:** Records balanced loan repayments separating balance-sheet principal reduction from expense items.
- **Sub-features:**
  - `DEBT-002.1` **Double-entry split posting:** Principal reduces the liability ledger account (non-expense); interest and fees post to `"Interest"` and `"Bank Fees"` expense categories so Reports reconcile against ledger postings.
  - `DEBT-002.2` **Repayment history:** Lists all historical repayments per liability (`list_debt_repayments`).
- **Implementation references:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/repayment-dialog.tsx`.

#### `DEBT-003` — Accrued Interest Logging
- **Status:** Implemented
- **Description:** Tracks periodic interest accrued on active liabilities.
- **Sub-features:**
  - `DEBT-003.1` **Interest records:** Stores `period_start`, `period_end` (`>= period_start`), `amount_minor`, `rate_used`, `interest_type`, and optional note.
  - `DEBT-003.2` **Optional posted transaction link:** Links accrued interest to `posted_transaction_id` when posted to the ledger.
- **Implementation references:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/debt-actions-dialogs.tsx`.

#### `DEBT-004` — Deterministic Amortization Projections
- **Status:** Implemented
- **Description:** Computes monthly debt payoff schedules and total projected interest.
- **Sub-features:**
  - `DEBT-004.1` **Multi-model math:** Uses `rust_decimal` supporting `none`, `simple`, and `compound` interest calculations.
  - `DEBT-004.2` **Safety bound:** Caps projection loops at `600` months (50 years) to prevent unbounded iteration on non-amortizing inputs.
- **Implementation references:** `src-tauri/src/domain/debts.rs`, `app/src/features/debts/components/debt-projection-card.tsx`.

---

### 3.12 Analytics, Reports & Insights (`ANLY`)

#### `ANLY-001` — Net Worth Valuation & Snapshot Caching
- **Status:** Implemented
- **Description:** Computes consolidated assets minus liabilities in the reporting currency with historical FX separation.
- **Sub-features:**
  - `ANLY-001.1` **Snapshot caching:** Caches in `net_worth_snapshot` keyed by `(as_of_date, reporting_currency_code)`; skips ledger scans when `(ledger_seq, rate_set_hash)` matches.
  - `ANLY-001.2` **Historical FX effect:** Tracks `fx_effect_minor` to separate true balance growth from exchange-rate fluctuation in `NetWorthChart`.
  - `ANLY-001.3` **Itemized breakdown:** Lists contributing assets, liabilities, native amounts, converted amounts, and FX rates used without silent `1:1` fallback.
- **Implementation references:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/{net-worth-card,net-worth-chart}.tsx`.

#### `ANLY-002` — Safe-to-Spend Liquidity Calculator
- **Status:** Implemented
- **Description:** Computes genuinely spendable cash after deducting commitments.
- **Sub-features:**
  - `ANLY-002.1` **Deduction breakdown:** Starts from spendable asset accounts and subtracts pending outflows, active savings earmarks, and reserved upcoming recurring obligations.
  - `ANLY-002.2` **Account transparency:** Returns explicit lists of included spendable accounts and excluded non-spendable/archived accounts.
- **Implementation references:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/safe-to-spend-card.tsx`.

#### `ANLY-003` — Daily Spending Allowance
- **Status:** Implemented
- **Description:** Divides remaining budget or discretionary capacity across the inclusive remaining days of the current period.
- **Sub-features:**
  - `ANLY-003.1` **Timezone-aware day count:** Uses `days_remaining(range, today)` in the workspace's IANA timezone (`0` once period ends).
  - `ANLY-003.2` **Per-budget & overall pacing card:** Displayed in `DailyAllowanceCard` under Analytics → Safe-to-Spend and Dashboard.
- **Implementation references:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/daily-allowance-card.tsx`.

#### `ANLY-004` — Recurring Obligations & `auto_post` Flag
- **Status:** Partial
- **Description:** Manages recurring bills, subscriptions, reserved amounts, and savings plans feeding Safe-to-Spend and notifications.
- **Sub-features:**
  - `ANLY-004.1` **Full CRUD:** Supports `bill | subscription | reserved | savings_plan` kinds and `weekly | monthly | quarterly | yearly | one_off` cadences with active toggle and deletion.
  - `ANLY-004.2` **Reserve & reminder integration:** Feeds `Safe-to-Spend` reserves when `is_reserved = true` and triggers due/past-due notifications inside `evaluate_notifications()`.
  - `ANLY-004.3` **`auto_post` flag *(Placeholder/Unwired)*:** Boolean column exists in DB and API DTOs (`CreateRecurringObligationInput`, `UpdateRecurringObligationInput`, `analytics-api.ts`), but **no backend logic executes automatic transaction posting**.
- **Implementation references:** `src-tauri/src/domain/analytics.rs`, `app/src/features/analytics/components/recurring-obligations-panel.tsx`.

#### `ANLY-005` — Emergency Fund Runway Planner
- **Status:** Implemented
- **Description:** Tracks months of essential expense runway against a designated cash account or savings goal.
- **Sub-features:**
  - `ANLY-005.1` **Target configuration:** `EmergencyConfigDialog` configures `target_months` (default `6`), optional `designated_account_id`, optional `designated_goal_id`, and optional `monthly_expense_override_minor`.
  - `ANLY-005.2` **Status & projection:** Computes current savings, target amount, funded %, and runway projection in `EmergencyFundCard` / `EmergencyProjectionCard`.
- **Implementation references:** `src-tauri/src/domain/analytics.rs`, `app/src/features/emergency-fund/pages/emergency-fund-page.tsx`.

#### `ANLY-006` — Reconciled Financial Reports & Offline Smart Insights
- **Status:** Partial
- **Description:** Generates ledger-reconciled financial statements and deterministic offline financial insights.
- **Sub-features:**
  - `ANLY-006.1` **6 UI report tabs:** `ReportsView` renders `Income vs Expense`, `Cash Flow Statement`, `Category Breakdown`, `Budgets`, `Savings`, and `Debts`, with date pickers, custom SVG charts, reconciliation badges, and CSV export.
  - `ANLY-006.2` **2 backend-only report commands *(Unwired in UI)*:** `get_expense_report` (`fetchExpenseReport`) and `get_trends_report` (`fetchTrendsReport`) are implemented in Rust and typed in `analytics-api.ts` but have **no tab or view** in `ReportsView`.
  - `ANLY-006.3` **Deterministic offline Smart Insights:** `get_insights()` runs 7 local rules: 30-day category spike (`> +25%` vs 3-month average), budget overrun/warning, savings goals due `<= 30` days, highest-APR debt tip, emergency fund below 100%, missing FX rate warning, and live ledger reconciliation alert.
- **Implementation references:** `src-tauri/src/domain/reports.rs`, `src-tauri/src/domain/insights.rs`, `app/src/features/analytics/components/{reports-view,smart-insights-panel}.tsx`, `app/src/features/analytics/api/analytics-api.ts`.

---

### 3.13 Notifications & Reminders (`NOTIF`)

#### `NOTIF-001` — Deduplicated Rule-Based Alert Evaluator
- **Status:** Implemented
- **Description:** Evaluates local financial conditions and stores idempotent alerts in SQLite.
- **Sub-features:**
  - `NOTIF-001.1` **3 alert rules:** Budget thresholds (`over_budget`, `warning`, `alert` per period), upcoming/overdue recurring obligations (`today + 3 days`), and savings milestones (`50%`, `100%`).
  - `NOTIF-001.2` **Deduplication:** `INSERT OR IGNORE` keyed by `UNIQUE dedupe_key` prevents duplicate notifications across repeated evaluations.
- **Implementation references:** `src-tauri/src/domain/notifications.rs`.

#### `NOTIF-002` — In-App Notification Bell & Drawer
- **Status:** Implemented
- **Description:** Displays local alert history and unread counts inside the desktop shell header.
- **Sub-features:**
  - `NOTIF-002.1` **Badge & filtered list:** Shows unread count badge and lists notifications filterable by unread/category.
  - `NOTIF-002.2` **Read controls:** Supports marking individual notifications read or marking all read.
- **Implementation references:** `app/src/features/notifications/components/{notification-bell,notification-drawer}.tsx`.

#### `NOTIF-003` — Native OS Push, Quiet Hours & Preferences
- **Status:** Implemented
- **Description:** Delivers OS desktop notifications while honoring user channel preferences and quiet hours.
- **Sub-features:**
  - `NOTIF-003.1` **OS push dispatch:** Uses `@tauri-apps/plugin-notification` on launch to request permission and send the latest unread alert.
  - `NOTIF-003.2` **Quiet hours & delivery log:** Validates 24h `HH:MM` quiet hours including midnight-wrapping spans (e.g., `22:00` → `07:00`); logs `in_app`/`desktop` deliveries as `sent` or `suppressed` in `notification_delivery`.
  - `NOTIF-003.3` **Locked security category:** DB `CHECK` enforces `in_app = 1` and `locked = 1` on the `security` notification category.
- **Implementation references:** `src-tauri/src/domain/notifications.rs`, `app/src/features/settings/components/notifications-section.tsx`, `app/src/app/app-shell-layout.tsx`.

---

### 3.14 Import, Export & Legacy Migration (`IO`)

#### `IO-001` — Tabular Statement Import Preview & Mapping
- **Status:** Partial
- **Description:** Reads statement files locally, infers column headers, and suggests mappings before import.
- **Sub-features:**
  - `IO-001.1` **Backend preview & auto-mapping:** `imports.rs` uses `csv` and `calamine` to parse `.csv`, `.txt`, `.xlsx`, and `.xls` files (handling Excel serial dates and trimming float `.0` suffixes), returning headers, sample rows, total count, and heuristic `suggested_mapping`.
  - `IO-001.2` **File-picker mismatch:** `ImportWizardDialog`'s native open dialog filter restricts selection to `["csv", "tsv", "txt"]`—`.xlsx`/`.xls` files are omitted from the picker filter despite backend support, while `.tsv` is rejected by Rust `detect_format()`.
- **Implementation references:** `src-tauri/src/domain/imports.rs`, `app/src/features/imports/components/{import-wizard-dialog,column-mapping-step}.tsx`.

#### `IO-002` — Import Staging, Amount Normalization & Duplicate Review
- **Status:** Implemented
- **Description:** Validates staged rows, normalizes messy currency strings, flags duplicates, and commits approved rows atomically.
- **Sub-features:**
  - `IO-002.1` **Amount normalization & fingerprinting:** Strips `$`, `៛`, currency codes, commas, spaces, and converts `(12.34)` accounting negatives before `parse_money`. Flags `duplicate_exact` and `duplicate_potential` rows scoped strictly to `job_id`.
  - `IO-002.2` **Interactive review & atomic commit:** `DuplicateReviewStep` lets users choose `import` or `skip` per candidate; `commit_import_job()` inserts all valid/approved rows in one SQLite transaction via `create_transaction_in_tx()`. Also supports `cancel_import_job()`.
- **Implementation references:** `src-tauri/src/domain/imports.rs`, `app/src/features/imports/components/duplicate-review-step.tsx`.

#### `IO-003` — Formula-Safe Multi-Format Data Export
- **Status:** Implemented
- **Description:** Exports local financial data in 4 portable formats using native Save dialogs.
- **Sub-features:**
  - `IO-003.1` **Formats & scopes:** Supports `csv`, `xlsx` (`rust_xlsxwriter`), `pdf` (`pdf-writer`), and `json` across scopes `all`, `transactions`, `accounts`, `budgets`, and `reports`, honoring active transaction register filters across all pages.
  - `IO-003.2` **Sanitization:** Prefixes CSV/XLSX cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`; maps non-ASCII symbols (`៛` → `KHR `, `€` → `EUR `, `£` → `GBP `, dashes) for PDF Helvetica Type1 compatibility.
  - `IO-003.3` **Atomic write & history:** Writes via `.tmp` → rename and logs completed exports in `export_job` (`list_exports`).
- **Implementation references:** `src-tauri/src/domain/exports.rs`, `app/src/features/privacy/components/data-export-dialog.tsx`.

#### `IO-004` — Legacy v0.1.0 PostgreSQL JSON Migration
- **Status:** Implemented
- **Description:** Migrates legacy `xakufinance-legacy-export-v1` JSON bundles (schema v1) into the encrypted SQLCipher desktop database.
- **Sub-features:**
  - `IO-004.1` **Preview & workspace selection:** `preview_legacy_migration()` parses counts, totals by currency, and emits warnings if multiple workspaces exist.
  - `IO-004.2` **Isolated staging & debt link backfill:** Loads records into a temporary encrypted SQLCipher DB (`PRAGMA foreign_keys = OFF` for cyclic references), runs `backfill_legacy_debt_journal_links()`, re-enables FKs, and ensures system ledger accounts exist for all active currencies.
  - `IO-004.3` **Checksum verification & atomic swap:** Verifies `foreign_key_check`, ledger balance, and per-account balance checksums, takes a pre-migration recovery backup, and swaps atomically via `replace_database_atomically()`.
- **Implementation references:** `src-tauri/src/migration/legacy_v1.rs`, `app/src/features/migration/components/legacy-migration-dialog.tsx`.

---

### 3.15 Security, Backup, Privacy & Diagnostics (`SEC`)

#### `SEC-001` — SQLCipher 4 Encryption & OS Keyring Custody
- **Status:** Implemented
- **Description:** Encrypts all local financial data at rest using a hardware/OS-managed key.
- **Sub-features:**
  - `SEC-001.1` **Fail-closed encryption:** Opens `data/finance.db` with `PRAGMA cipher_compatibility = 4`, verifies non-empty `PRAGMA cipher_version`, and refuses unencrypted fallback.
  - `SEC-001.2` **Keystore lifecycle:** Generates/retrieves a 32-byte random hex key in Windows Credential Manager (`com.xakuprojects.xakufinance` / `db_master_key`). Uses `InMemory` variant for tests.
- **Platform availability:** `keyring` crate enables `windows-native` only.
- **Implementation references:** `src-tauri/src/database/connection.rs`, `src-tauri/src/security/keystore.rs`.

#### `SEC-002` — Optional Argon2id App Lock
- **Status:** Partial
- **Description:** Optional local screen lock (disabled by default) protecting access to the desktop UI with an Argon2id-hashed PIN or password.
- **Sub-features:**
  - `SEC-002.1` **PIN/password setup & UI lock screen:** Locks on startup when enabled and manually via header `Lock` button; verifies current secret to change/disable (`>= 4` numeric digits for PIN, `>= 6` chars for password in Rust).
  - `SEC-002.2` **Idle timeout setting *(Placeholder/Unwired)*:** `auto_lock_minutes` (default `15`) is stored and editable in `SecuritySection`, but **no idle timer or activity listener** triggers `lock_app_now()`.
  - `SEC-002.3` **IPC lock gate *(Placeholder/Unwired)*:** `AppError::Locked` (`"APP_LOCKED"`) is defined in `errors/mod.rs`, but financial read/write IPC commands do **not** enforce `!app_lock.is_locked()`.
- **Existing limitation:** `SecuritySection` checks `newSecret.length < 4` client-side for both modes, while Rust enforces numeric-only PINs and `>= 6` chars for passwords. No unlock rate limiting exists beyond Argon2id hashing cost.
- **Implementation references:** `src-tauri/src/security/applock.rs`, `src-tauri/src/errors/mod.rs`, `app/src/features/settings/components/security-section.tsx`, `app/src/app/app-shell-layout.tsx`.

#### `SEC-003` — Portable Argon2id `.zip` Backups & Atomic Restore
- **Status:** Partial
- **Description:** Creates SHA-256-verified encrypted `.zip` backups (`xakufinance-backup-v1`) and restores them atomically across devices.
- **Sub-features:**
  - `SEC-003.1` **Backend backup & verify:** Uses SQLite's online backup API, converts staged copy to `DELETE` journal mode, rekeys with Argon2id (`m=19456`, `t=2`, `p=1`, 16-byte random salt) when passphrase `>= 8` chars is provided, writes `manifest.json` with SHA-256, and re-verifies post-write.
  - `SEC-003.2` **Atomic restore:** Validates archive SHA-256, `quick_check`, foreign keys, and ledger balance; applies migrations if older schema; creates a `pre_restore` safety backup; rekeys back to local keyring key; and swaps atomically via `replace_database_atomically()`.
  - `SEC-003.3` **UI `backupType` mismatch *(Defect)*:** `BackupSection` passes `backupType: passphrase.trim() ? "portable" : "manual"` straight through `backup-api.ts` and `commands/backup.rs` to `backup/service.rs`. `validate_backup_type()` rejects `"portable"`, and `create_backup()` requires a passphrase for `"manual"`, so **creating backups via Settings UI fails in both passphrase and non-passphrase cases**.
- **Existing limitation:** `AppShellLayout` invalidates `queryKey: ["backups"]`, whereas `BackupSection` caches under `["settings", "backups"]`.
- **Implementation references:** `src-tauri/src/backup/service.rs`, `src-tauri/src/commands/backup.rs`, `app/src/features/backup/api/backup-api.ts`, `app/src/features/settings/components/backup-section.tsx`, `app/src/features/backup/components/restore-backup-dialog.tsx`.

#### `SEC-004` — Scheduled Automatic Backups & Retention Pruning
- **Status:** Partial
- **Description:** Automates periodic local backups and prunes old snapshots safely.
- **Sub-features:**
  - `SEC-004.1` **Launch-time schedule:** Runs `daily` (default), `weekly`, or `monthly` backup on launch when elapsed time since `last_auto_backup_at` meets the interval.
  - `SEC-004.2` **Safe retention pruning:** `prune_automatic_backups()` retains `1..=100` (default `10`) `daily`/`weekly`/`monthly`/`exit` backups without deleting `manual` or recovery backups.
  - `SEC-004.3` **`backup_on_exit` toggle *(Placeholder/Unwired)*:** Persisted in `backup_settings` and exposed in `BackupSection`, but **no Tauri `on_window_event(CloseRequested)` handler** executes a backup on exit.
- **Implementation references:** `src-tauri/src/backup/service.rs`, `src-tauri/src/lib.rs`, `app/src/features/settings/components/backup-section.tsx`.

#### `SEC-005` — Safe Local Workspace Reset
- **Status:** Implemented
- **Description:** Wipes all local user financial data without breaking schema migrations, currency catalog, or immutability triggers.
- **Sub-features:**
  - `SEC-005.1` **Confirmation & trigger-safe wipe:** Requires exact `"RESET"` phrase; temporarily disables FKs outside transaction, drops the 3 `BEFORE DELETE` immutability triggers, clears 38 user data tables, and recreates the triggers inside the same transaction.
  - `SEC-005.2` **Post-reset integrity check:** Re-enables `foreign_keys = ON` and verifies zero rows in `pragma_foreign_key_check`.
- **Implementation references:** `src-tauri/src/domain/settings.rs`, `app/src/features/settings/components/privacy-section.tsx`.

#### `SEC-006` — Health Checks, Storage Diagnostics & Data Map
- **Status:** Implemented
- **Description:** Exposes runtime database health metrics, file-size diagnostics, and local data transparency.
- **Sub-features:**
  - `SEC-006.1` **`health_check`:** Reports `cipher_version`, `schema_version`, `quick_check`, `foreign_keys`, `journal_mode`, and `synchronous`.
  - `SEC-006.2` **`get_storage_diagnostics`:** Reports DB/WAL byte sizes, file paths, cipher/schema versions, ledger balance status, and drift details.
  - `SEC-006.3` **Local data map:** `privacy-api.ts::getDataMap()` returns a static client-side summary of 3 local data categories (accounts/ledger, planning records, OS keystore key) confirming zero third-party sharing.
- **Implementation references:** `src-tauri/src/database/connection.rs`, `src-tauri/src/domain/settings.rs`, `app/src/features/privacy/api/privacy-api.ts`, `app/src/features/settings/components/{security,privacy,workspace}-section.tsx`.

---

### 3.16 Visual Design, Theme, i18n, Motion & Web Landing (`UIWEB`)

#### `UIWEB-001` — Dual Theme Design System & Reusable UI Primitives
- **Status:** Implemented
- **Description:** Unified Obsidian & Gold (dark) / Warm Alabaster & Brass (light) design token system and accessible component library.
- **Sub-features:**
  - `UIWEB-001.1` **CSS token system:** Complete variables for backgrounds, surfaces, borders, text, brand gold (`#F0B90B`), WCAG-adjusted light accent text (`#8A6508`), semantic statuses, 4px spacing, radii, shadows, and chart colors.
  - `UIWEB-001.2` **14 UI primitives:** `Button`/`IconButton`, `Card`, `PageHeader`, `MetricCard`, `StatusBadge`, `SegmentedControl`, `ProgressIndicator`, `DialogShell`/`ConfirmDialog`, `FormControls`, `StateViews` (`EmptyState`, `ErrorState`, `Skeleton`, `DataTableContainer`), `FilterBar`, `AnimatedThemeToggler`, `MotionPrimitives`, `LanguageSwitcher`. *(Note: `app/src/components/theme-toggle.tsx` exists in the repo as an unused/superseded component.)*
  - `UIWEB-001.3` **Bundled offline typography:** `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`, and `@fontsource/noto-sans-khmer` imported directly in `main.tsx`.
- **Implementation references:** `app/src/styles/{tokens,tailwind}.css`, `app/src/components/ui/*.tsx`, `app/src/main.tsx`.

#### `UIWEB-002` — Animated Theme Switcher & Zero-FOUC Boot
- **Status:** Implemented
- **Description:** Instant dark/light/system theme management with smooth circular reveal animation and no flash of unstyled content.
- **Sub-features:**
  - `UIWEB-002.1` **Pre-paint theme init:** `/theme-init.js` applies `.dark` and `data-theme` before React mounts, respecting `localStorage["theme"]` and OS preference.
  - `UIWEB-002.2` **Circular View Transition:** `ThemeProvider` expands a `520ms` (`cubic-bezier(0.4, 0, 0.2, 1)`) radial `clip-path` from the toggle element center using the View Transitions API, canceling safely on rapid clicks and skipping under `prefers-reduced-motion`. Preview picker available in Settings → Workspace.
- **Implementation references:** `app/public/theme-init.js`, `app/src/lib/theme-context.tsx`, `app/src/components/ui/animated-theme-toggler.tsx`, `app/src/features/settings/components/theme-preview-picker.tsx`.

#### `UIWEB-003` — English & Khmer (`km`) Localization
- **Status:** Implemented
- **Description:** Bilingual runtime translation covering desktop UI and web landing page.
- **Sub-features:**
  - `UIWEB-003.1` **Runtime i18n context:** `t(englishKey, vars?)` performs exact lookup with `{var}` interpolation and English fallback, persisting `localStorage["xaku-language"]` and updating `<html lang="km">` (which swaps fonts to `Noto Sans Khmer`).
  - `UIWEB-003.2` **Modular Khmer dictionary:** 10 populated domain files (`accounts`, `analytics`, `dashboard`, `debts`, `landing`, `planning`, `settings`, `shell`, `transactions`, `ui`) merged into `KM_DICTIONARY`, plus an empty `misc.ts` placeholder file (`{}`).
- **Implementation references:** `app/src/lib/i18n/i18n-context.tsx`, `app/src/lib/i18n/km/*.ts`, `app/src/components/ui/language-switcher.tsx`.

#### `UIWEB-004` — Motion Primitives & Reduced-Motion Compliance
- **Status:** Implemented
- **Description:** Consistent UI transitions honoring system reduced-motion settings globally.
- **Sub-features:**
  - `UIWEB-004.1` **Motion components:** `MotionStagger`, `MotionStaggerItem`, `MotionCard` (optional `hoverLift`), and `PageFadeIn` (`motion/react`, `UI_EASE_OUT = [0.23, 1, 0.32, 1]`).
  - `UIWEB-004.2` **Global reduced-motion handling:** `<MotionConfig reducedMotion="user">`, `useReducedMotion()`, GSAP `gsap.matchMedia()`, Three.js static frame mode, and CSS `@media (prefers-reduced-motion: reduce)`.
- **Implementation references:** `app/src/components/ui/motion-primitives.tsx`, `app/src/app/providers.tsx`, `app/src/styles/tailwind.css`.

#### `UIWEB-005` — Web Landing & Verified Download Showcase
- **Status:** Implemented
- **Description:** Public-facing marketing, product walkthrough, and installer verification page shown in browsers.
- **Sub-features:**
  - `UIWEB-005.1` **Story & capability showcase:** Renders problem/solution contrasts, 4 interactive capability panels (`ledger`, `currency`, `planning`, `backups`), and 4 security guarantee cards.
  - `UIWEB-005.2` **Live sample charts & FX switcher:** Demonstrates `KpiSparkline`, `FinancialLineAreaChart`, `CashFlowForecastChart`, `FinancialDonutChart` (interactive highlight), and `WaterfallChart` with working `USD`/`Dual`/`KHR` toggle (`4100` FX rate).
  - `UIWEB-005.3` **Installer selector & SEO:** Switches between NSIS (`.exe`, `9.88 MiB`) and MSI (`.msi`, `12.82 MiB`) GitHub Releases downloads with click-to-copy SHA-256 checksums. Includes canonical/OG/Twitter meta tags, Schema.org `SoftwareApplication` JSON-LD, `robots.txt`, and `sitemap.xml`.
- **Implementation references:** `app/src/features/landing/{landing-page.tsx,landing-data.ts,components/landing-header.tsx}`, `app/index.html`, `app/public/{robots.txt,sitemap.xml}`.

#### `UIWEB-006` — Three.js 3D Hero Sculpture & GSAP Scroll Choreography
- **Status:** Implemented
- **Description:** Interactive WebGL 3D centerpiece and scroll-triggered editorial animation on the landing page.
- **Sub-features:**
  - `UIWEB-006.1` **Procedural WebGL scene:** Renders 6 ascending growth bars with edge wireframes, `CatmullRomCurve3` golden trend tube, levitating minted coin with hexagonal emblems, floor grid axes, and 140 ambient rising particles.
  - `UIWEB-006.2` **Pointer parallax & theme sync:** Smoothly tilts rig with mouse position and updates material colors/emissives/opacities live when switching dark/light theme; adapts camera/scale below `768px`.
  - `UIWEB-006.3` **Fallback, cleanup & GSAP:** Checks WebGL support, renders a single frame under `prefers-reduced-motion`, disposes GPU resources on unmount; GSAP runs `.hero-stagger` entrance and one-shot `.scroll-reveal` triggers.
- **Implementation references:** `app/src/features/landing/components/hero-three-canvas.tsx`, `app/src/features/landing/landing-page.tsx`.

---

## 04. Feature Status Matrix

| ID | Module | Feature | Status | Implementation Reference |
|---|---|---|---|---|
| `SHELL-001` | Shell | Dual-Mode Runtime Entry & Routing | Implemented | `app/src/app/router.tsx` |
| `SHELL-002` | Shell | Single-Instance Window & Window-State | Implemented | `src-tauri/src/lib.rs`, `tauri.conf.json` |
| `SHELL-003` | Shell | Collapsible Sidebar & Mobile Drawer | Implemented | `app/src/app/app-shell-layout.tsx` |
| `SHELL-004` | Shell | Header Utility Bar | Implemented | `app/src/app/app-shell-layout.tsx` |
| `SHELL-005` | Shell | Quick-Jump Command Palette (`Ctrl+K`) | Implemented | `app/src/app/app-shell-layout.tsx` |
| `SHELL-006` | Shell | Automatic Workspace Bootstrap & Hooks | Implemented | `src-tauri/src/lib.rs`, `connection.rs` |
| `CURR-001` | Currency | Configurable ISO-4217 Currency Registry | Implemented | `src-tauri/src/domain/currency.rs` |
| `CURR-002` | Currency | Historical Exchange Rate Storage & Lookup | Implemented | `src-tauri/src/domain/currency.rs` |
| `CURR-003` | Currency | Global Display Currency Mode | Implemented | `app/src/lib/currency-context.tsx`, `money.tsx` |
| `CURR-004` | Currency | Exact Integer Minor-Unit Engine | Implemented | `src-tauri/src/domain/money.rs` |
| `LEDGER-001` | Ledger | Automated System & Entity Ledger Accounts | Implemented | `src-tauri/src/domain/ledger.rs` |
| `LEDGER-002` | Ledger | Balanced Journal Posting Engine | Implemented | `src-tauri/src/domain/ledger.rs` |
| `LEDGER-003` | Ledger | Immutability Triggers & Reversals | Implemented | `0001_initial_schema.sql`, `ledger.rs` |
| `LEDGER-004` | Ledger | Ledger Reconciliation Engine | Implemented | `src-tauri/src/domain/ledger.rs` |
| `ACCT-001` | Accounts | Multi-Type Account Management | Implemented | `src-tauri/src/domain/accounts.rs` |
| `ACCT-002` | Accounts | Ledger-Derived Balances & Chart | Implemented | `accounts.rs`, `statement-sheet.tsx` |
| `ACCT-003` | Accounts | Opening Balances (Liability Sign-Safe) | Implemented | `src-tauri/src/domain/accounts.rs` |
| `ACCT-004` | Accounts | Account Archiving & Restoration | Implemented | `accounts.rs`, `archive-account-dialog.tsx` |
| `TXN-001` | Transactions | Keyset Virtualized Register | Implemented | `transactions.rs`, `transactions-table.tsx` |
| `TXN-002` | Transactions | Multi-Filter Search & Filtered CSV Export | Implemented | `transactions-page.tsx`, `exports.rs` |
| `TXN-003` | Transactions | Create/Edit w/ Optimistic Locking | Implemented | `transactions.rs`, `create-transaction-drawer.tsx` |
| `TXN-004` | Transactions | Multi-Category Transaction Splits | Implemented | `transactions.rs`, `split-editor.tsx` |
| `TXN-005` | Transactions | Status Lifecycle, Archive & Audit Drawer | Implemented | `transactions.rs`, `transaction-audit-drawer.tsx` |
| `XFER-001` | Transfers | Same-Currency Atomic Transfers | Implemented | `transfers.rs`, `transfer-dialog.tsx` |
| `XFER-002` | Transfers | Cross-Currency FX Transfers | Implemented | `transfers.rs`, `transfer-dialog.tsx` |
| `XFER-003` | Transfers | Transfer History & Reversal Archival | Implemented | `transfers.rs`, `account-actions-dialogs.tsx` |
| `TAXON-001` | Taxonomy | Hierarchical Categories & Reassign Archive | Implemented | `categories.rs`, `category-tag-manager-dialog.tsx` |
| `TAXON-002` | Taxonomy | Custom Tag Management | Implemented | `src-tauri/src/domain/tags.rs` |
| `TAXON-003` | Taxonomy | Necessity Tiers & Tag Analytics | Implemented | `tags.rs`, `spending-by-tag-card.tsx` |
| `DASH-001` | Dashboard | Single-IPC 9-Widget Dashboard | Implemented | `dashboard.rs`, `dashboard-page.tsx` |
| `DASH-002` | Dashboard | Customizable Widget Layout | Implemented | `dashboard.rs`, `dashboard-layout-dialog.tsx` |
| `DASH-003` | Dashboard | Custom Zero-Dep SVG Chart Suite | Implemented | `app/src/components/charts/*.tsx` |
| `BUDG-001` | Budgets | Timezone-Aware Financial Periods | Implemented | `src-tauri/src/domain/periods.rs` |
| `BUDG-002` | Budgets | Category-Tree Budgets & Thresholds | Implemented | `budgets.rs`, `budget-card.tsx` |
| `BUDG-003` | Budgets | Positive Rollover, Close & Overview | Implemented | `budgets.rs`, `budgets-page.tsx` |
| `SAVE-001` | Savings | Linked-Account & Earmark Goals | Implemented | `savings.rs`, `savings-page.tsx` |
| `SAVE-002` | Savings | Unallocated Capacity Cap & Contributions | Implemented | `savings.rs`, `contribute-dialog.tsx` |
| `SAVE-003` | Savings | Savings Projections & KPI Summary | Implemented | `goal-projection-card.tsx`, `savings-page.tsx` |
| `DEBT-001` | Debts | Liability Tracking & Ledger Provisioning | Implemented | `debts.rs`, `debts-page.tsx` |
| `DEBT-002` | Debts | Principal / Interest / Fee Repayments | Implemented | `debts.rs`, `repayment-dialog.tsx` |
| `DEBT-003` | Debts | Accrued Interest Logging | Implemented | `debts.rs`, `debt-actions-dialogs.tsx` |
| `DEBT-004` | Debts | Deterministic Amortization Projections | Implemented | `debts.rs`, `debt-projection-card.tsx` |
| `ANLY-001` | Analytics | Net Worth & Snapshot Caching | Implemented | `analytics.rs`, `net-worth-card.tsx` |
| `ANLY-002` | Analytics | Safe-to-Spend Liquidity Calculator | Implemented | `analytics.rs`, `safe-to-spend-card.tsx` |
| `ANLY-003` | Analytics | Daily Spending Allowance | Implemented | `analytics.rs`, `daily-allowance-card.tsx` |
| `ANLY-004` | Analytics | Recurring Obligations & `auto_post` Flag | Partial | `analytics.rs`, `recurring-obligations-panel.tsx` |
| `ANLY-005` | Analytics | Emergency Fund Runway Planner | Implemented | `analytics.rs`, `emergency-fund-page.tsx` |
| `ANLY-006` | Analytics | Reconciled Reports & Smart Insights | Partial | `reports.rs`, `insights.rs`, `reports-view.tsx` |
| `NOTIF-001` | Notifications | Deduplicated Rule Alert Evaluator | Implemented | `src-tauri/src/domain/notifications.rs` |
| `NOTIF-002` | Notifications | In-App Notification Bell & Drawer | Implemented | `app/src/features/notifications/` |
| `NOTIF-003` | Notifications | Native OS Push, Quiet Hours & Prefs | Implemented | `notifications.rs`, `notifications-section.tsx` |
| `IO-001` | Import/Export | Tabular Statement Preview & Mapping | Partial | `imports.rs`, `import-wizard-dialog.tsx` |
| `IO-002` | Import/Export | Staging, Normalization & Dedup Review | Implemented | `imports.rs`, `duplicate-review-step.tsx` |
| `IO-003` | Import/Export | Formula-Safe CSV/XLSX/PDF/JSON Export | Implemented | `exports.rs`, `data-export-dialog.tsx` |
| `IO-004` | Import/Export | Legacy v0.1.0 JSON Migration | Implemented | `legacy_v1.rs`, `legacy-migration-dialog.tsx` |
| `SEC-001` | Security | SQLCipher 4 & OS Keyring Custody | Implemented | `connection.rs`, `keystore.rs` |
| `SEC-002` | Security | Optional Argon2id App Lock | Partial | `applock.rs`, `security-section.tsx` |
| `SEC-003` | Security | Portable Argon2id `.zip` Backups & Restore | Partial | `backup/service.rs`, `backup-section.tsx` |
| `SEC-004` | Security | Scheduled Auto-Backups & Pruning | Partial | `backup/service.rs`, `backup-section.tsx` |
| `SEC-005` | Security | Safe Local Workspace Reset | Implemented | `settings.rs`, `privacy-section.tsx` |
| `SEC-006` | Security | Health Checks, Diagnostics & Data Map | Implemented | `connection.rs`, `settings.rs`, `privacy-api.ts` |
| `UIWEB-001` | UI/Web | Dual Theme Tokens & 14 UI Primitives | Implemented | `tokens.css`, `app/src/components/ui/` |
| `UIWEB-002` | UI/Web | Animated Theme Switcher & Zero-FOUC | Implemented | `theme-context.tsx`, `theme-init.js` |
| `UIWEB-003` | UI/Web | English & Khmer (`km`) Localization | Implemented | `app/src/lib/i18n/i18n-context.tsx`, `km/` |
| `UIWEB-004` | UI/Web | Motion Primitives & Reduced Motion | Implemented | `motion-primitives.tsx`, `providers.tsx` |
| `UIWEB-005` | UI/Web | Web Landing & Download Showcase | Implemented | `app/src/features/landing/`, `index.html` |
| `UIWEB-006` | UI/Web | Three.js 3D Sculpture & GSAP Scroll | Implemented | `hero-three-canvas.tsx`, `landing-page.tsx` |

*(Superseded/unused component note: `app/src/components/theme-toggle.tsx` remains in the repository but is not imported anywhere; `AnimatedThemeToggler` is used instead.)*

---

## 05. Feature Relationships and Dependencies

```mermaid
flowchart LR
    CURR["CURR (Currencies, FX & Money)"] --> LEDGER["LEDGER (Journal & Triggers)"]
    LEDGER --> ACCT["ACCT (Accounts & Opening)"]
    LEDGER --> TXN["TXN (Transactions, Splits & Audit)"]
    LEDGER --> XFER["XFER (Transfers & FX Spread)"]
    LEDGER --> DEBT["DEBT (Liabilities & Repayments)"]
    TAXON["TAXON (Categories & Tags)"] --> TXN
    TAXON --> BUDG["BUDG (Budgets & Rollover)"]
    ACCT --> SAVE["SAVE (Goals & Earmarks)"]
    TXN --> SAVE
    TXN --> ANLY["ANLY (Net Worth, Safe-to-Spend, Reports, Insights)"]
    BUDG --> ANLY
    SAVE --> ANLY
    DEBT --> ANLY
    CURR --> ANLY
    ANLY --> DASH["DASH (9-Widget Dashboard & Charts)"]
    BUDG --> NOTIF["NOTIF (Alerts & OS Push)"]
    SAVE --> NOTIF
    ANLY --> NOTIF
    TXN --> IO["IO (Imports, Exports & Migration)"]
    SEC["SEC (SQLCipher, Lock, Backup, Reset)"] --> LEDGER
    SEC --> SHELL["SHELL (App Shell & Startup)"]
    UIWEB["UIWEB (Theme, i18n, Motion, Charts)"] --> DASH
    UIWEB --> SHELL
```

Key operational couplings:
- **`LEDGER` is the single balance source:** `ACCT`, `XFER`, `DEBT`, `ANLY` (Net Worth & Safe-to-Spend), `DASH`, and `SEC` (backup/migration verification) all read or validate against `posting` and `journal_entry`.
- **`CURR` gates cross-currency rollups:** `ANLY-001` (Net Worth), `TAXON-003` (Tag Analytics), `ANLY-006` (Reports & Insights), and `DASH-001` never mix currencies `1:1`; missing FX rates isolate foreign totals and emit an `fx:missing:*` insight.
- **`SAVE-002` reads pending outflows:** Earmark capacity checks deduct pending `TXN` outflows before allowing new allocations.
- **`ANLY-002` (Safe-to-Spend) combines 4 modules:** Spendable `ACCT` balances − pending `TXN` outflows − active `SAVE` earmarks − reserved `ANLY-004` recurring obligations.
- **`IO-002` reuses `TXN-003`:** Atomic batch import commits call `create_transaction_in_tx()` directly so imported rows obey identical ledger, category, and validation invariants.
- **`SHELL-006` gates background evaluators:** Notification evaluation (`NOTIF-001`) and scheduled backups (`SEC-004`) run only after workspace initialization and App Lock unlock (`isReady`).

---

## 06. Feature Availability and Configuration

### Runtime Availability Matrix
| Capability | Tauri Desktop (Windows x64) | Web Browser |
|---|---|---|
| `LandingPage`, `HeroThreeCanvas`, GSAP, sample charts | Available at `/landing` or `/download` | Available at `/`, `/landing`, `/download` |
| Theme switcher (`light`/`dark`/`system`) & EN/KM language switcher | Available | Available |
| All financial modules (`ACCT`, `TXN`, `XFER`, `BUDG`, `SAVE`, `DEBT`, `ANLY`, `NOTIF`, `IO`, `SEC`) | Available (local SQLCipher IPC) | Unavailable (`DesktopEntry` prompt at `/app/*`) |
| Native file dialogs, OS toast notifications, reveal-in-Explorer | Available | Unavailable |

### Existing Configuration Keys & Storage Locations
| Scope | Key / Setting | Allowed Values / Default | Controlling Feature |
|---|---|---|---|
| `localStorage` | `theme` | `light` \| `dark` \| `system` (default `dark`) | `UIWEB-002` |
| `localStorage` | `xaku-language` | `en` \| `km` (default `en`) | `UIWEB-003` |
| `localStorage` | `xaku_currency_mode` | `USD` \| `KHR` \| `BOTH` (default `BOTH`) | `CURR-003` |
| `localStorage` | `xaku_usd_khr_rate` | Positive number (default `4100`) | `CURR-003` |
| SQLite `app_settings` | `app_lock` | `{ enabled, mode: pin\|password, password_hash, auto_lock_minutes, updated_at }` | `SEC-002` |
| SQLite `app_settings` | `backup_settings` | `{ auto_enabled: true, frequency: daily\|weekly\|monthly, backup_on_exit: false, retention_count: 10, last_auto_backup_at }` | `SEC-004` |
| SQLite `workspace` | `reporting_currency_code`, `locale`, `timezone`, `theme`, `week_start` | Active ISO currency, valid IANA tz, `week_start` `1..=7` | `SHELL-006` |
| Build Env | `OPENSSL_NO_ASM`, `PERL`, `RUST_LOG` | Optional `RUST_LOG` (default `xakufinance=info,warn`) | `SEC-001` / Build |

---

## 07. Feature Implementation Reference

| Feature ID | Feature | Relevant Files or Components | Entry Point |
|---|---|---|---|
| `SHELL-001` | Dual-Mode Entry & Routing | `app/src/app/router.tsx`, `app/src/lib/ipc/client.ts` | `router`, `isTauriRuntime()` |
| `SHELL-002` | Single-Instance & Window State | `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json` | `run()` |
| `SHELL-003`–`005` | Sidebar, Header Bar & `Ctrl+K` Palette | `app/src/app/app-shell-layout.tsx` | `AppShellLayout` |
| `SHELL-006` | Workspace Bootstrap & Hooks | `src-tauri/src/commands/system.rs`, `src-tauri/src/database/connection.rs` | `setup()`, `initialize_workspace` |
| `CURR-001`–`002` | Currencies & FX Rates | `src-tauri/src/domain/currency.rs`, `src-tauri/src/commands/currency.rs` | `upsert_currency`, `get_exchange_rate` |
| `CURR-003` | Display Currency Switcher | `app/src/lib/currency-context.tsx`, `app/src/components/money.tsx` | `CurrencyProvider`, `MoneyDisplay` |
| `CURR-004` | Minor-Unit Engine | `src-tauri/src/domain/money.rs`, `app/src/lib/money.ts` | `parse_money`, `convert_money` |
| `LEDGER-001`–`004` | Double-Entry Core & Reconciliation | `src-tauri/src/domain/ledger.rs`, `0001_initial_schema.sql` | `post_entry`, `reverse_entry`, `reconcile_ledger` |
| `ACCT-001`–`004` | Accounts, Opening, Archive & Sheet | `src-tauri/src/domain/accounts.rs`, `app/src/features/accounts/` | `list_accounts`, `StatementSheet` |
| `TXN-001`–`005` | Transactions, Splits & Audit | `src-tauri/src/domain/transactions.rs`, `app/src/features/transactions/` | `list_transactions`, `TransactionsPage` |
| `XFER-001`–`003` | Same/Cross-Currency Transfers | `src-tauri/src/domain/transfers.rs`, `app/src/features/transfers/` | `create_transfer`, `TransferDialog` |
| `TAXON-001`–`003` | Categories, Tags & Necessity | `src-tauri/src/domain/{categories,tags}.rs`, `app/src/features/categories/` | `archive_category`, `get_tag_analytics` |
| `DASH-001`–`002` | 9-Widget Dashboard & Layout | `src-tauri/src/domain/dashboard.rs`, `app/src/features/dashboard/` | `get_dashboard`, `DashboardPage` |
| `DASH-003` | Custom SVG Chart Suite | `app/src/components/charts/*.tsx` | `charts/index.ts` |
| `BUDG-001`–`003` | Periods, Budgets & Rollover | `src-tauri/src/domain/{periods,budgets}.rs`, `app/src/features/budgets/` | `resolve_period`, `close_budget_period`, `BudgetsPage` |
| `SAVE-001`–`003` | Savings Goals & Earmarks | `src-tauri/src/domain/savings.rs`, `app/src/features/savings/` | `record_savings_contribution`, `SavingsPage` |
| `DEBT-001`–`004` | Liabilities, Repayments & Projections | `src-tauri/src/domain/debts.rs`, `app/src/features/debts/` | `record_debt_repayment`, `DebtsPage` |
| `ANLY-001`–`005` | Net Worth, Safe-to-Spend, Obligations, EF | `src-tauri/src/domain/analytics.rs`, `app/src/features/{analytics,emergency-fund}/` | `get_net_worth`, `get_safe_to_spend`, `EmergencyFundPage` |
| `ANLY-006` | Reports & Offline Insights | `src-tauri/src/domain/{reports,insights}.rs`, `reports-view.tsx`, `smart-insights-panel.tsx` | `ReportsView`, `get_insights` |
| `NOTIF-001`–`003` | Alerts, Drawer & OS Push | `src-tauri/src/domain/notifications.rs`, `app/src/features/notifications/` | `evaluate_notifications`, `NotificationBell` |
| `IO-001`–`002` | Imports & Duplicate Review | `src-tauri/src/domain/imports.rs`, `app/src/features/imports/` | `preview_import_file`, `ImportWizardDialog` |
| `IO-003` | Multi-Format Formula-Safe Exports | `src-tauri/src/domain/exports.rs`, `app/src/features/privacy/` | `export_data`, `DataExportDialog` |
| `IO-004` | Legacy v0.1.0 JSON Migration | `src-tauri/src/migration/legacy_v1.rs`, `app/src/features/migration/` | `execute_legacy_migration`, `LegacyMigrationDialog` |
| `SEC-001` | SQLCipher & OS Keyring | `src-tauri/src/database/connection.rs`, `src-tauri/src/security/keystore.rs` | `DatabaseManager::open`, `KeyStore` |
| `SEC-002` | Optional Argon2id App Lock | `src-tauri/src/security/applock.rs`, `security-section.tsx` | `set_app_lock`, `unlock_app` |
| `SEC-003`–`004` | Portable & Auto Backups | `src-tauri/src/backup/service.rs`, `backup-section.tsx`, `restore-backup-dialog.tsx` | `create_backup`, `restore_backup` |
| `SEC-005`–`006` | Workspace Reset & Diagnostics | `src-tauri/src/domain/settings.rs`, `privacy-section.tsx`, `privacy-api.ts` | `reset_local_data`, `get_storage_diagnostics` |
| `UIWEB-001`–`002` | Design System & Theme Transition | `app/src/styles/tokens.css`, `theme-context.tsx`, `theme-init.js` | `ThemeProvider`, `AnimatedThemeToggler` |
| `UIWEB-003`–`004` | EN/KM i18n & Motion Primitives | `app/src/lib/i18n/`, `app/src/components/ui/motion-primitives.tsx` | `I18nProvider`, `MotionStagger` |
| `UIWEB-005`–`006` | Web Landing, 3D Hero & GSAP | `app/src/features/landing/`, `app/index.html`, `app/public/` | `LandingPage`, `HeroThreeCanvas` |

---

## 08. Documentation Metadata

| Field | Value |
|---|---|
| **Analysis Date** | `2026-12-27` |
| **Project Version** | `1.0.0` |
| **Git Branch** | `develop` |
| **Git Commit Hash** | `9a553555ac4152386690ea9db26dae6022ccd1a8` (`9a55355`) |
| **Scope Inspected** | Full tracked source tree (`165` frontend files, `57` Rust files, `2` SQL migrations, `23` existing docs, scripts, CI config, test files, and `src-tauri/target/release/` artifact metadata) |
| **Verification Methods** | Direct static source inspection, cross-layer IPC tracing (UI → TS API → Tauri command → Rust domain → SQLite schema), `npm --prefix app run typecheck` (PASS), `npm --prefix app run lint` (PASS), recursive `TODO`/`FIXME` scan (0 hits) |
| **Not Verified at Runtime** | Vitest suite, Vite production bundle execution, `cargo fmt`, `cargo clippy`, `cargo test`, interactive desktop GUI clicking, OS notification delivery, WebGL rendering across GPUs, and whether the `2026-12-24 11:06:35` compiled release binary includes HEAD commit `9a55355` (`2026-12-24 11:07:59 +0700`) |
| **Documentation Limitations** | Scope is strictly limited to implemented/existing capabilities as of commit `9a55355`; no future features, roadmaps, or recommendations are included |
