# Changelog — XakuFinance

All notable changes to this project are recorded here. Format loosely follows Keep a Changelog.
**Nothing in this file may claim a feature is implemented when it is not.**

## [1.0.0] — 2026-12-07

### Added — Desktop Local-First Re-Architecture
- **Zero-Server Tauri 2 + Rust Backend (`src-tauri/`):** Replaced Django 5.2, DRF, PostgreSQL 16, Celery/Redis, Docker Compose, and JWT/2FA/OAuth with a compiled Rust modular monolith exposing 112 typed Tauri IPC commands over `tauri::generate_handler!`.
- **Encrypted Embedded SQLCipher 4 Database (`0001_initial_schema.sql`, `0002_performance_indexes.sql`):** Single local `data/finance.db` protected with AES-256 SQLCipher and a 32-byte key stored in OS credential storage (`keyring`), running `WAL`, `synchronous = FULL`, `foreign_keys = ON`, `128 MB` cache, immutable triggers, and zero silent SQLite fallback.
- **Exact Financial Core & 21 Repaired Legacy Defects (`src-tauri/src/domain/`):** Preserved and verified integer minor units (`i64`) + `rust_decimal` (`ROUND_HALF_UP`) across double-entry ledger, accounts, transactions, splits, tags, same/cross-currency transfers, budgets with positive rollover, savings goals (linked account & earmark caps), liabilities/debt amortization, Net Worth snapshots (`ledger_seq` + `rate_set_hash`), Safe-to-Spend, Daily Allowance, Emergency Fund, 8 reconciled reports, offline deterministic Insights, native CSV/XLSX/PDF/JSON exports (with formula sanitization), and streaming CSV/XLSX imports.
- **Legacy 0.1.0 Staging Migration Engine (`src-tauri/src/migration/`):** Imports `xakufinance-legacy-export-v1` JSON bundles into an encrypted staging SQLCipher database, repairs legacy unlinked debt journal entries (`backfill_legacy_debt_journal_links`), enforces `quick_check`, `foreign_key_check`, ledger drift, count, and balance checksum parity, saves automatic recovery backups, and performs atomic DB swap (`replace_database_atomically`).
- **Portable Encrypted `.zip` Backup & Atomic Restore (`src-tauri/src/backup/`):** Exports `xakufinance-backup-v1` archives with SHA-256 manifests and optional Argon2id passphrase re-keying for cross-machine restore, automatic scheduled backups with manual-backup-safe retention pruning, startup evaluation, and UI workflows in Settings and Welcome pages.
- **Optional Argon2id App Lock & Offline Assets:** Disabled-by-default desktop PIN/password lock (`security/applock.rs`), self-hosted `@fontsource/*` typography, and strict offline CSP (`script-src 'self'` with externalized `/theme-init.js`).
- **Virtualized Transactions Table & Performance Optimizations (`docs/PERFORMANCE.md`):** `@tanstack/react-virtual` row virtualization with keyset pagination, schema v2 covering/partial indexes, persistent `query_only` reader handle, consolidated report reconciliation scans, Criterion micro-benchmarks, and 1k–1M release benchmarks.

### Removed
- Deleted deprecated `backend/` Django 5.2 application, `docker-compose.yml`, `.dockerignore`, `.env.example`, `Makefile`, `scripts/*.py`/`dev.bat`, and online auth/email/OAuth flows.

---

## [0.1.0] — 2026-11-19 (Historical Web Prototype)

### Added
- 2026-11-19 — Phase 6 Security & Release:
  - Two-Factor Authentication (2FA) & Recovery: TOTP enrollment with proof-of-possession confirmation (RFC 6238, SHA-1), AES-128-CBC encrypted secret storage, single-use hashed recovery codes, password re-authentication gating for sensitive operations, intermediate MFA token login challenge flow, and frontend security settings suite (`two-factor-setup-dialog.tsx`, `two-factor-disable-dialog.tsx`, `recovery-codes-dialog.tsx`, `login-page.tsx`).
  - Privacy, Full Data Export & Account Deletion: Re-auth gated multi-format data export (JSON/CSV) compiling workspaces, accounts, transactions, splits, budgets, and goals (`apps.privacy.services.export`); transparent data inventory map (`apps.privacy.services.data_map`); 7-day grace period account deletion with immediate session revocation, user deactivation and anonymization, and truthful disclosure of 30-day immutable encrypted backup expiration (`apps.privacy.services.deletion`, `data-export-dialog.tsx`, `account-deletion-dialog.tsx`).
  - Automated Backups & Disaster Recovery: Automated encrypted database snapshot script (`scripts/backup_db.py`) utilizing client-side Fernet encryption and SHA-256 integrity checksums; disaster recovery restore script (`scripts/restore_db.py`) with pre-restore checksum verification, payload decryption, and automated post-restore zero ledger drift reconciliation gate.
  - Verification & Release Certification: Security and privacy query count budgets verified, 0.00 ledger drift confirmed across all workspaces, full backend test suite passing (308 tests, 100%), full frontend test suite passing (49 tests, 100%), OpenAPI 3.1 specification generated and validated with 0 errors, and comprehensive verification report published in `docs/reports/SECURITY_AND_RELEASE_REPORT.md`.
- 2026-11-19 — Phase 5 User Experience:
  - Customizable Dashboard: Canonical registry of 9 modular financial widgets (`dashboard_registry.py`), persistent per-user layout management with versioning and reset (`DashboardLayout`), server-side assembly endpoint (`GET /api/v1/dashboard/`, `/api/v1/dashboard/layout/`), accessible keyboard/button reordering dialog (`DashboardLayoutDialog`), responsive multi-column layout (`DashboardPage`), and zero-fabricated-zeroes empty states.
  - Notification Center & Reminders: Canonical notifications app (`apps.notifications`), deduplicated alerts (`Notification.dedupe_key`), automated background evaluators for budget thresholds (80% warning, 100% critical), upcoming bills (within 3 days), and savings milestones (50%, 100%). Check constraint and 409 Conflict locking for security preferences; REST API at `/api/v1/notifications/`, `/api/v1/notifications/unread-count/`, `/api/v1/notifications/read-all/`, and `/api/v1/notification-preferences/`. Frontend header `NotificationBell` with unread count badge and slide-over `NotificationDrawer` with category filtering.
  - Settings, Theme Toggle & Accessibility: Unified profile (`GET/PATCH /api/v1/me/`), workspace settings (`GET/PATCH /api/v1/workspace/`), and diagnostic summary (`GET /api/v1/workspace/summary/`). Accessible `ThemeToggle` component supporting Light, Dark, and System color themes with instant DOM updates and `localStorage` persistence. Full WCAG 2.2 AA accessibility pass with focus rings, ARIA landmarks, and keyboard navigation.
  - Performance & Verification: Bounded query budgets verified across all Phase 5 endpoints, 0.00 ledger drift confirmed across all workspaces via `check_ledger --fail-on-drift`, OpenAPI 3.1 specification generated and validated with 0 errors, test suite expanded to 295 backend pytest tests (100% pass) and 43 frontend vitest tests (100% pass), and clean TypeScript production build. Report in `docs/PHASE_5_REPORT.md`.
- 2026-11-18 — Phase 4 Financial Intelligence:
  - Net Worth & Snapshots: Ledger-backed as-of balances ($\text{Assets} - \text{Liabilities} = \sum \text{Postings}$), multi-currency conversions using strict FX priority hierarchy, `NetWorthSnapshot` sequence caching pinned to `workspace.ledger_seq` with automatic stale detection, REST API at `/api/v1/net-worth/` and `/api/v1/net-worth/history/`, and interactive UI (`NetWorthCard`, `NetWorthChart`).
  - Safe-to-Spend & Daily Allowance: Spendable cash minus pending outflows, reserved obligations, and active savings earmarks; daily allowance pacing across remaining flexible budgets; zero flooring with explanatory disclosure; `RecurringObligation` tracking for recurring bills and subscriptions; REST API at `/api/v1/safe-to-spend/`, `/api/v1/daily-allowance/`, and `/api/v1/recurring-obligations/`; and interactive UI (`SafeToSpendCard`, `DailyAllowanceCard`).
  - Financial Reports & Ledger Reconciliation: Income vs Expense statement, multi-period cash flow, category spending distribution with split itemization, and automated reconciliation verification auditing reports against exact `Posting` sums down to 0.00 drift; REST API at `/api/v1/reports/`; and interactive UI (`ReportsView`).
  - Performance & Verification: Query count budgets verified ($O(1)$ query complexity for net worth, safe-to-spend, daily allowance, and all reports), zero ledger drift verified via `check_ledger --fail-on-drift` across all workspaces, OpenAPI 3.1 validation clean, test suite expanded to 271 backend pytest tests (100% pass) and 35 frontend vitest tests (100% pass), and production frontend build verified.
- 2026-11-18 — Phase 3 Financial Planning:
  - Savings Goals & Earmarks: Multi-strategy savings (`linked_account` and `earmark`), row-locked allocation capacity constraints ($\sum \text{allocated} \le \text{account available balance}$), 4 contribution kinds (`transfer_in`, `earmark`, `adjustment`, `withdrawal`), goal archiving with automatic earmark release, timeline projections, REST API at `/api/v1/savings-goals/`, and interactive UI (`SavingsGoalCard`, `CreateGoalDialog`, `ContributeDialog`).
  - Debts & Liabilities: Dedicated 1:1 `LedgerAccount` per liability, double-entry disbursement (asset debit, liability credit), split repayments (principal debit to liability, interest/fee debits to expense, credit to asset), strictly ledger-derived outstanding balance (`-SUM(postings)`), accrued interest recording, payoff amortization projections, REST API at `/api/v1/debts/`, and interactive UI (`DebtCard`, `CreateDebtDialog`, `RepaymentDialog`, `DebtProjectionCard`).
  - Emergency Fund Planner: Essential spending analytics over 90-day lookback, manual override baseline with source disclosure (`computed` vs `override`), coverage targets (3/6/12 months), designated source linking (account or goal), earmark conflict detection when backing accounts are earmarked to other goals, REST API at `/api/v1/emergency-fund/`, and interactive UI (`EmergencyFundCard`, `EmergencyConfigDialog`, `EmergencyProjectionCard`).
  - Performance & Verification: Query budgets verified ($O(1)$ queries for savings, debts, and emergency fund), zero ledger drift verified via `check_ledger --fail-on-drift` across all workspaces, OpenAPI 3.1 validation clean, test suite expanded to 237 backend pytest tests (100% pass) and 30 frontend vitest tests (100% pass), and production frontend build verified.
- 2026-11-18 — Phase 2 Core Financial Management:
  - Internal account transfers with same-currency and cross-currency FX clearing legs (`Transfer` model, `create_transfer`, `archive_transfer`, `/api/v1/transfers/`, and `TransferDialog`).
  - 2-level category hierarchy with kind matching and active transaction reassignment guard (`Category.parent`, `CategorySerializer`, `/api/v1/categories/`).
  - Tag & spending necessity analytics breakdown (`GET /api/v1/tags/analytics/`, `SpendingByTagCard`).
  - Budget management & positive-only rollover engine (`Budget`, `BudgetPeriod`, `BudgetRollover`, `calculate_budget_period_spending`, `close_budget_period`, `/api/v1/budgets/`, `BudgetCard`, `BudgetList`).
  - Multi-step CSV import engine with column mapping and duplicate scoring review (`ImportJob`, `ImportRecord`, `DuplicateCandidate`, `stage_csv_import`, `detect_duplicates`, `commit_import_job`, `/api/v1/imports/`, `ImportWizardDialog`).
  - Query count budgets: transfers list in 1 query; categories tree in 4 queries; tags analytics in 4 queries.
  - Test coverage expanded to 204 backend pytest tests (100%) and 20 frontend Vitest tests (100%) with 0 ledger drift.

- 2026-11-17 — Planning package established:
  - `README.md`, `GLOSSARY.md`, `.AGENT.md`
  - `docs/SRS.md`, `docs/FEATURE_MATRIX.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`,
    `docs/ACCOUNTING_RULES.md`, `docs/API_SPECIFICATION.md`, `docs/SECURITY.md`, `docs/TESTING.md`,
    `docs/ROADMAP.md`, `docs/RISKS.md`, `docs/ACCEPTANCE_CRITERIA.md`, `docs/DESIGN_SYSTEM.md`,
    `docs/REPOSITORY_STRUCTURE.md`
  - `docs/adr/0001`–`0006`
  - `.agent/` operating context, standards, workflows, and checklists
  - Phase 1 implementation plan in `docs/superpowers/plans/`
- 2026-11-17 — Backend scaffold (Phase 1, Task 1):
  - Django 5.2 project with split settings (`base`, `local`, `test`, `production`)
  - `GET /health/live` and `GET /health/ready`, request-id middleware, stable error envelope
  - `pyproject.toml` with pytest, ruff, and mypy configuration
  - `docker-compose.yml` (PostgreSQL 16 on host port 55432, Redis on 56379), `Makefile`,
    CI workflow, `.env.example`, `.gitignore`, `.dockerignore`
  - Generated and validated `docs/openapi.yaml`
- 2026-11-17 — Identity, currency reference data, and registration (Phase 1, Task 4):
  - `User` (email login, Argon2id), `UserProfile`, `DashboardLayout`, `Workspace` models
  - `ref_currency` with USD and KHR seeded by data migration
  - Atomic `register_user` service and `POST /api/v1/auth/register/`
  - One workspace per user enforced by a unique `owner`; profile and workspace created in the same
    transaction
- 2026-11-17 — Rotating refresh sessions and revocation (Phase 1, Task 5):
  - `UserSession` ledger of refresh lineages with hashed IPs and device metadata
  - `POST /auth/login/`, `/auth/refresh/`, `/auth/logout/`, `/auth/logout-all/`,
    `GET /auth/sessions/`, and `DELETE /auth/sessions/{id}/`
  - Refresh tokens rotate on every use; replaying an old token revokes the family
  - Refresh cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to `/api/v1/auth/`
  - Progressive login lockout: 5 failures in 15 minutes, escalating to 1/5/15/60 minutes
- 2026-11-17 — Email verification, password reset, and Google sign-in (Phase 1, Task 6):
  - `IdentityToken` stores SHA-256 hashes only; 24-hour verification and 1-hour reset tokens, both
    single use, with new tokens superseding unused predecessors
  - `POST /auth/verify-email/`, `/auth/verify-email/resend/`, `/auth/password/forgot/`,
    `/auth/password/reset/`, and `/auth/google/`
  - Registration now emails a verification link; password reset revokes every session and never
    reveals whether an account exists
  - `SocialIdentity` links Google subjects; existing password accounts require explicit linking and
    unverified Google emails are refused
  - Per-email and per-IP throttles on password reset, plus throttles on login, registration, and
    verification resends
  - Plain-text email templates in `backend/apps/identity/templates/identity/emails/`; console backend
    locally, Mailpit service in Compose for SMTP testing
- 2026-11-17 — Optional TOTP 2FA and recovery codes (Phase 1, Task 7):
  - `TwoFactorConfig` stores a 160-bit TOTP secret only as versioned Fernet ciphertext;
    `MFAChallenge` is a hashed, 5-minute, single-use token between password success and a code
  - `POST /auth/2fa/setup/`, `/auth/2fa/confirm/`, `/auth/2fa/verify/`, `/auth/2fa/disable/`, and
    `/auth/2fa/recovery-codes/`, plus `POST /auth/reauth/`
  - Login and Google sign-in return `202 {mfa_required, mfa_token, methods}` when 2FA is enabled
  - Replay protection records the last accepted time-step; five failures in ten minutes lock
    verification for fifteen minutes
  - Ten single-use recovery codes, Argon2id-hashed, returned once and invalidated as a batch on
    regeneration; disabling 2FA emails a security notification
  - Enrollment and recovery-code regeneration require a password reauthentication (`reauth_at`)
    inside a ten-minute window

- 2026-11-18 — Workspace Scoping & Multi-Tenancy (Phase 1, Task 8):
  - `WorkspaceScopedModel` and `WorkspaceScopedManager` auto-filtering queries by workspace.
  - `IsWorkspaceMember` DRF permission class strictly verifying access boundaries.
  - Cross-workspace isolation integration tests ensuring zero data leakage across workspaces.
- 2026-11-18 — Double-Entry Engine & PostgreSQL Triggers (Phase 1, Tasks 9–10):
  - System ledger accounts (Equity, Opening Balances, Retained Earnings, Category Ledger Accounts).
  - PostgreSQL trigger `trg_assert_journal_entry_balanced` asserting sum(amount) == 0 per currency.
  - PostgreSQL trigger `trg_prevent_posting_update_delete` locking journal entries and postings into immutable records.
  - `post_entry`, `reverse_entry`, and `reconcile_workspace` services.
  - Management command `check_ledger --fail-on-drift` validating zero accounting drift.
- 2026-11-18 — Transactions, Splits & Audit History (Phase 1, Task 11):
  - `Transaction`, `TransactionSplit`, `TransactionTag`, and `TaggedItem` models.
  - Dynamic multi-category splitting with validation that split totals equal transaction amount.
  - Status lifecycle (`pending`, `completed`, `cancelled`) ensuring only completed transactions hit ledger postings.
  - `TransactionAudit` recording revisions, actor, timestamp, reason, and previous JSON snapshot.
- 2026-11-18 — Account Lifecycle Services (Phase 1, Task 12):
  - `create_account`, `archive_account`, `restore_account`, and `change_currency` services.
  - Non-zero balance acknowledgement guard on archiving.
  - Currency immutability once ledger postings exist.
  - Dynamic `account_balance` selector deriving balances directly from ledger postings.
- 2026-11-18 — REST API & Idempotency (Phase 1, Task 13):
  - REST ViewSets for Accounts, Transactions, Categories, and Tags.
  - Cursor-based pagination (`(created_at, id)`).
  - RFC 7807 structured error envelope across all endpoints.
  - Redis-backed `Idempotency-Key` deduplication on write operations.
  - Auto-generated OpenAPI 3.1 specification validated via `spectacular`.
- 2026-11-18 — Frontend Architecture & UI Features (Phase 1, Tasks 14–15):
  - React 19 + TypeScript 5.8 + Vite + Tailwind CSS v4 setup adhering to `docs/DESIGN_SYSTEM.md`.
  - Obsidian (`#0F1216`) and Binance Gold (`#F0B90B`) tokens.
  - Typed Money library (`src/lib/money.ts`) with integer minor units arithmetic.
  - API client with automatic 401 token refresh queue.
  - UI pages and dialogs: Login, Register, Accounts listing, Statement drawer, Account creation, Archive dialog, Transactions table, Transaction creation drawer, Dynamic split editor with live balancing, and Audit drawer.
- 2026-11-18 — Phase 1 Hardening & Exit Verification (Phase 1, Task 16):
  - `seed_workspace` management command.
  - Query count regression budget: transaction listing optimized to 3 queries (select_related + in-memory tag prefetch).
  - Comprehensive exit review artifact created at `docs/PHASE_1_REPORT.md`.

### Decisions
- Double-entry ledger with system accounts is the accounting foundation.
- Money is stored as integer minor units; no floats anywhere.
- One transaction aggregate with type-specific detail tables; edits reverse and repost.
- Single workspace per user; no collaboration in V1.
- Golden `#F0B90B` brand accent, dark-first, with a text-safe gold for light mode.
- Transactions are account-currency only; FX exists only on transfers.
- Receipt attachments/OCR, multi-workspace, bank sync, and AI chat are out of V1.

### Known limitations
- Phase 1 Foundation is fully shipped, tested, and verified.
- Internal account transfers and foreign exchange clearing are scheduled for Phase 2.1.
- Budget management and positive rollover calculations are scheduled for Phase 2.2.
- Safe-to-Spend and Daily Spending Allowance calculations are scheduled for Phase 2.3.
- Analytics, financial reports, and CSV/JSON data import/export are scheduled for Phase 2.4 and 2.5.

---

## Template for future entries

```
## [Phase X.Y] — YYYY-MM-DD
### Added
- 2026-11-18 — Phase 2 Core Financial Management:
  - Internal account transfers with same-currency and cross-currency FX clearing legs (`Transfer` model, `create_transfer`, `archive_transfer`, `/api/v1/transfers/`, and `TransferDialog`).
  - 2-level category hierarchy with kind matching and active transaction reassignment guard (`Category.parent`, `CategorySerializer`, `/api/v1/categories/`).
  - Tag & spending necessity analytics breakdown (`GET /api/v1/tags/analytics/`, `SpendingByTagCard`).
  - Budget management & positive-only rollover engine (`Budget`, `BudgetPeriod`, `BudgetRollover`, `calculate_budget_period_spending`, `close_budget_period`, `/api/v1/budgets/`, `BudgetCard`, `BudgetList`).
  - Multi-step CSV import engine with column mapping and duplicate scoring review (`ImportJob`, `ImportRecord`, `DuplicateCandidate`, `stage_csv_import`, `detect_duplicates`, `commit_import_job`, `/api/v1/imports/`, `ImportWizardDialog`).
  - Query count budgets: transfers list in 1 query; categories tree in 4 queries; tags analytics in 4 queries.
  - Test coverage expanded to 204 backend pytest tests (100%) and 20 frontend Vitest tests (100%) with 0 ledger drift.

- <user-visible capability> (<requirement IDs>)
### Changed
- <behavior change and why>
### Fixed
- <defect> (<test that now covers it>)
### Security
- <control added or finding resolved>
### Database
- <migration name and effect>
### Known limitations
- <what remains, with owner/phase>
```
