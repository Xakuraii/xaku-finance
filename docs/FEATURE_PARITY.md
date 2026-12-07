# XakuFinance 0.1.0 → 1.0.0 Feature Parity & Migration Matrix

**Audit Baseline Date:** 2026-12-07  
**Legacy Version:** XakuFinance 0.1.0 (Django 5.2 + DRF + PostgreSQL 16 + React 19 SPA)  
**Target Version:** XakuFinance 1.0.0 (Tauri 2 + Rust + SQLite/SQLCipher + React 19 Desktop)  
**Completion Status:** All 21 verified 0.1.0 defects resolved; all core, planning, analytics, migration, backup, and optimization work completed and tested.

---

## 1. Feature Migration Matrix

Classifications used:
- **Preserve**: Existing UI/workflow kept intact with IPC adapter swap.
- **Migrate to Rust**: Authoritative backend domain logic re-engineered in Rust + SQLite/SQLCipher.
- **Replace with desktop equivalent**: Web/server mechanism replaced with native desktop/offline capability.
- **Optimize**: Existing bottleneck improved (virtualization, pagination, caching, batching, code splitting).
- **Remove (not applicable)**: Online auth, server ops, or multi-tenant infrastructure removed in single-user desktop mode.
- **Repair**: Existing 0.1.0 defect explicitly corrected during migration.

| Existing Feature | Current Implementation (0.1.0) | New Implementation (1.0.0) | Classification | Migration Status | Test Coverage (0.1.0 → 1.0.0 Target) |
|---|---|---|---|---|---|
| **Financial Dashboard** | `workspaces/services/dashboard.py` + `DashboardPage` (9 widgets, period selector, layout dialog) | Rust `dashboard_service` + SQLite aggregations + `DashboardPage` via IPC | Migrate to Rust, Optimize, Repair | Implemented & Verified (1.0.0) | Django `test_dashboard*` + Vitest → Rust unit/int + Vitest |
| **Account Management** | `accounts/` + `StatementSheet`, `CreateAccountDialog`, `ArchiveAccountDialog` (7 types, USD/KHR, spendable flag) | Rust `accounts` domain + ledger reconciliation + native dialogs | Migrate to Rust, Preserve | Implemented & Verified (1.0.0) | Django `test_accounts*` → Rust unit/int + proptest |
| **Opening Balances** | `transactions/services/opening.py` (`OpeningBalance`, 1 per account) | Rust `opening_balance` service (repairs liability sign bug!) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_opening.py` → Rust unit/int |
| **Transaction Management** | `transactions/` + `TransactionsPage`, `TransactionsTable`, `CreateTransactionDrawer`, `TransactionAuditDrawer` | Rust `transactions` + SQLite FTS/indexed queries + virtualized paginated table (`@tanstack/react-virtual`) | Migrate to Rust, Optimize, Repair | Implemented & Verified (1.0.0) | Django `test_transactions*` → Rust unit/int + Vitest |
| **Transaction Splits** | `TransactionSplit` + DB deferred trigger + `SplitEditor` | Rust atomic split validation + SQLite trigger + `SplitEditor` | Migrate to Rust, Preserve | Implemented & Verified (1.0.0) | Django `test_splits.py` + `split-editor.test.tsx` → Rust + proptest |
| **Transaction Audit History** | `TransactionAudit` + append-only trigger + `TransactionAuditDrawer` | Rust immutable audit append + SQLite `BEFORE UPDATE/DELETE` trigger | Migrate to Rust, Preserve | Implemented & Verified (1.0.0) | Django `test_edit.py` → Rust int |
| **Internal Transfers & FX** | `transactions/services/transfer.py` + `TransferDialog` (same & cross-currency) | Rust atomic `transfer` service (repairs `allows_negative_balance`, FX gain clamping, archive PK bug) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_transfers*` + `transfer-dialog.test.tsx` → Rust + proptest |
| **Categories & Hierarchy** | `categories/` (income/expense, parent/child, archive w/ reassignment) | Rust `categories` service (repairs ledger reassignment sync on archive) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_categories.py` → Rust int |
| **Tags & Necessity Analytics** | `tags/` + `SpendingByTagCard` (tags + essential/important/lifestyle/unplanned) | Rust `tags` service (repairs currency filtering & workspace currency lookup) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_tag_analytics.py` + Vitest → Rust + Vitest |
| **Double-Entry Ledger** | `ledger/` (`LedgerAccount`, `JournalEntry`, `Posting`, deferred zero-sum & currency triggers) | Rust `ledger` engine + SQLite `CHECK` & `TRIGGER` enforcement + `reconcile_workspace` | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_ledger*` + Hypothesis → Rust + proptest |
| **Currency & FX Rate Management** | `ref_currency` + `ExchangeRate` model (NO API/UI in 0.1.0; frontend had localStorage-only rate) | Rust `currency` & `exchange_rate` CRUD + persisted FX history + optional offline-safe UX | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | `money.py`/`money.test.ts` → Rust `rust_decimal` + `ExchangeRate` tests |
| **Budgets & Positive Rollover** | `budgets/` (`Budget`, `BudgetPeriod`, `BudgetRollover`, `close_budget_periods`) + `BudgetsPage` | Rust `budgets` engine + automatic period-close catch-up + N+1 elimination | Migrate to Rust, Optimize | Implemented & Verified (1.0.0) | Django `test_budgets*`, `test_rollover.py` + Vitest → Rust + Vitest |
| **Financial Periods** | `FinancialPeriod` + `common/periods.py` (`calendar_month/week/year/custom`) | Rust `chrono` + `chrono-tz` period boundary engine | Migrate to Rust, Preserve | Implemented & Verified (1.0.0) | Django `test_periods.py` → Rust unit |
| **Savings Goals & Allocations** | `savings/` (`SavingsGoal`, `SavingsContribution`, `SavingsAllocation`) + `SavingsPage` | Rust `savings` service (unifies `linked_account` vs `earmark` & pending outflow checks) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_savings*` + Vitest → Rust + proptest |
| **Debts & Liabilities** | `debts/` (`Liability`, `DebtRepayment`, `DebtInterestRecord`) + `DebtsPage` | Rust `debts` service (links `current_journal_entry`, supports simple vs compound projection, clean archive) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_debt*` + Vitest → Rust + proptest |
| **Net Worth & Snapshots** | `analytics/net_worth.py` + `NetWorthCard` + `NetWorthChart` (custom SVG) | Rust `net_worth` service (invalidates on `rate_set_hash`, computes `fx_effect_minor`, forbids silent 1:1 fallback) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_net_worth*` + Vitest → Rust + Vitest |
| **Safe-to-Spend** | `analytics/safe_to_spend.py` + `SafeToSpendCard` + `RecurringObligation` | Rust `safe_to_spend` (repairs `SAVINGS_PLAN` double-counting, archived pending leak, FX fallback, adds Obligations UI) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_safe_to_spend*` + Vitest → Rust + Vitest |
| **Daily Spending Allowance** | `analytics/daily_allowance.py` + `DailyAllowanceCard` | Rust `daily_allowance` (repairs multi-currency addition, period handling, negative deficit deduction) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Vitest → Rust unit/int + Vitest |
| **Emergency Fund Planner** | `analytics/emergency_fund.py` + `EmergencyFundPage` | Rust `emergency_fund` (repairs multi-currency essential expense sum & target conversion) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_emergency_fund*` + Vitest → Rust + Vitest |
| **Reports & Analytics** | `analytics/reports.py` + `ReportsView` (custom SVG charts + client CSV) | Rust `reports` engine (repairs cross-currency raw sum & reconciliation mismatch; distinct income/expense/trends/budget/savings/debt reports) | Migrate to Rust, Repair | Implemented & Verified (1.0.0) | Django `test_reports.py` + Vitest → Rust + Vitest |
| **Smart Financial Insights** | Missing in 0.1.0 (only mentioned in docs) | Deterministic offline Rust `insights` engine (spending anomalies, budget burn rate, savings pace, debt payoff tips) | Migrate to Rust (New offline impl) | Implemented & Verified (1.0.0) | Rust unit/int + Vitest |
| **Notifications & Reminders** | `notifications/` (`Notification`, `NotificationPreference`, `NotificationDelivery`, manual evaluate, 30s frontend poll) | Rust evaluator + `tauri-plugin-notification` native OS alerts + quiet hours + catch-up on launch (no email service) | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Django `test_notification*` + Vitest → Rust + Vitest |
| **Data Import (CSV / Excel)** | `imports/` (CSV only; raw `fetch` auth bug; `max_score` duplicate bug) | Rust streaming `csv` + `calamine` (`.xlsx`/`.xls`) importer + repaired duplicate scorer + native file open dialog | Migrate to Rust, Optimize, Repair | Implemented & Verified (1.0.0) | Django `test_imports*` + Vitest → Rust + Vitest |
| **Data Export (CSV / Excel / PDF / JSON)** | `privacy/services/export.py` (broken `AttributeError`s; no XLSX/PDF; blob links) + client CSV | Rust `csv` + `rust_xlsxwriter` + Rust-native PDF + formula-injection neutralization + native Save dialog | Migrate to Rust, Repair, Replace with desktop equivalent | Implemented & Verified (1.0.0) | Django `test_export.py` + Vitest → Rust + Vitest |
| **Backup & Restore** | `scripts/backup_db.py` / `restore_db.py` (CLI Fernet pg_dump only; no UI/API) | In-app Settings **Backup & Restore** + Welcome Restore: genuine `.zip` w/ portable encrypted SQLCipher DB, Argon2id key, manifest, retention, auto-backup, rollback | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Rust backup/restore/corrupt-zip/cross-device tests |
| **Legacy 0.1.0 Data Migration** | None in 0.1.0 | `export_legacy_v1` (one-time exporter) + Rust `migration` importer w/ staging DB, checksum reconciliation & report | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Django `test_export_legacy_v1.py` + Rust migration parity tests |
| **Settings & Local Profile** | `workspaces/api/settings_views.py` + `SettingsPage` (Profile, Workspace, Security, Privacy, Notifications) | Rust `settings` + local profile + `SettingsPage` (General, Appearance, Financial, Notifications, Backup & Restore, Security & Privacy, Storage & Maintenance, About & Updates) | Migrate to Rust, Replace with desktop equivalent | Implemented & Verified (1.0.0) | Django `test_settings.py` + Vitest → Rust + Vitest |
| **Optional Application Lock** | None (used online login + 2FA) | Disabled-by-default local PIN/password lock (Argon2id hash) clearly separated from SQLCipher OS-keystore DB encryption | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Rust security unit/int tests |
| **Online Authentication, JWT, 2FA, Google OAuth, Email Verification** | `identity/` (`UserSession`, `IdentityToken`, `SocialIdentity`, `TwoFactorConfig`, `RecoveryCode`, `MFAChallenge`) + `LoginPage` / `RegisterPage` | **Removed completely.** Replaced by zero-auth immediate desktop launch + `WelcomePage` (`Get Started`, `Restore`, `Migrate`) | Remove (not applicable) | Implemented & Verified (1.0.0) | Removed (replaced by `WelcomePage` & lock tests) |
| **Offline Fonts & Assets** | Google Fonts CDN in `index.html`; `gsi/client` script | Self-hosted `@fontsource/{inter,jetbrains-mono,plus-jakarta-sans}` bundled in Vite; strict offline CSP | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Vite offline build + CSP verification |
| **Desktop Shell & Packaging** | Docker Compose + Django WSGI/ASGI + Vite SPA | Tauri 2 (`single-instance`, `window-state`, `dialog`, `notification`, `opener`, `updater`), SQLCipher encrypted DB, NSIS/MSI installer | Replace with desktop equivalent | Implemented & Verified (1.0.0) | Rust + Tauri build + clean-VM installer test |

---

## 2. Complete 0.1.0 REST Endpoint → 1.0.0 Tauri IPC Command Mapping

| 0.1.0 HTTP Method & Path | 0.1.0 View | 1.0.0 Tauri IPC Command / Disposition | Notes |
|---|---|---|---|
| `GET /health/live`, `GET /health/ready` | `health_live`, `health_ready` | `health_check` | Checks SQLCipher `cipher_version`, `quick_check`, `foreign_keys`, `WAL` |
| `GET /api/schema/`, `GET /api/docs/`, `GET /admin/` | `Spectacular*`, Django Admin | **REMOVED** | Replaced by `docs/IPC_SPECIFICATION.md` and typed TS bindings |
| `POST /api/v1/auth/*` (all 18 identity/auth/2FA/Google/session/password-reset/email-verify endpoints) | `apps.identity.api.views.*` | **REMOVED** | Single-user local desktop app; no online identity or sessions |
| `GET /api/v1/accounts/` | `AccountViewSet.list` | `list_accounts` | Returns accounts with ledger-derived balances |
| `POST /api/v1/accounts/` | `AccountViewSet.create` | `create_account` | Atomic account + ledger account + optional opening balance |
| `GET /api/v1/accounts/<pk>/` | `AccountViewSet.retrieve` | `get_account` | Single account detail + balance |
| `PATCH /api/v1/accounts/<pk>/` | `AccountViewSet.partial_update` | `update_account` | Safe metadata update |
| `DELETE /api/v1/accounts/<pk>/` | `AccountViewSet.destroy` | **REMOVED (use `archive_account`)** | Hard delete disabled to preserve ledger history |
| `POST /api/v1/accounts/<pk>/archive/` | `AccountViewSet.archive` | `archive_account` | Soft archive with reason |
| `POST /api/v1/accounts/<pk>/restore/` | `AccountViewSet.restore` | `restore_account` | Restore archived account |
| `POST /api/v1/accounts/<pk>/opening-balance/` | `AccountViewSet.opening_balance` | `set_opening_balance` | Repairs liability sign bug |
| `GET /api/v1/categories/` | `CategoryViewSet.list` | `list_categories` | Supports `include_archived`, `kind`, `flat` |
| `POST /api/v1/categories/` | `CategoryViewSet.create` | `create_category` | Enforces unique `(kind, lower(name), parent)` |
| `PATCH /api/v1/categories/<pk>/` | `CategoryViewSet.partial_update` | `update_category` | Updates name/icon/color/sort |
| `DELETE /api/v1/categories/<pk>/` | `CategoryViewSet.destroy` | **REMOVED (use `archive_category`)** | Never hard-delete referenced categories |
| `POST /api/v1/categories/<pk>/archive/` | `CategoryViewSet.archive` | `archive_category` | Reassigns & updates ledger postings atomically |
| `GET, POST, PATCH, DELETE /api/v1/tags/*` | `TagViewSet` | `list_tags`, `create_tag`, `update_tag`, `delete_tag` | `delete_tag` blocked if referenced |
| `GET /api/v1/tags/analytics/` | `TagViewSet.analytics` | `get_tag_analytics` | Repairs currency filtering & default currency |
| `GET, POST, PATCH /api/v1/budgets/` | `BudgetViewSet` | `list_budgets`, `create_budget`, `update_budget` | `DELETE` removed in favor of `archive_budget` |
| `POST /api/v1/budgets/<pk>/archive/` | `BudgetViewSet.archive` | `archive_budget` | Soft archive |
| `GET /api/v1/budgets/<pk>/periods/` | `BudgetViewSet.periods` | `list_budget_periods` | Historical & open periods |
| `POST /api/v1/budgets/<pk>/close_period/` | `BudgetViewSet.close_period` | `close_budget_period` | Positive-only rollover w/ cap |
| `GET /api/v1/budgets/overview/` | `BudgetViewSet.overview` | `get_budget_overview` | Batched query (fixes N+1) |
| `GET, POST /api/v1/imports/*` | `ImportJobViewSet` | `preview_import_file`, `stage_import`, `list_import_records`, `resolve_import_duplicate`, `commit_import_job`, `cancel_import_job` | Supports CSV + XLSX/XLS via native dialog |
| `GET /api/v1/transactions/` | `TransactionViewSet.list` | `list_transactions` | Keyset pagination + DB filtering |
| `POST /api/v1/transactions/` | `TransactionViewSet.create` | `create_transaction` | Atomic ledger posting + splits + tags + audit |
| `GET /api/v1/transactions/<pk>/` | `TransactionViewSet.retrieve` | `get_transaction` | Detail with splits & tags |
| `PATCH /api/v1/transactions/<pk>/` | `TransactionViewSet.partial_update` | `update_transaction` | Optimistic locking (`expected_version`) + tags + status + type guard |
| `DELETE /api/v1/transactions/<pk>/` | `TransactionViewSet.destroy` | **REMOVED (use `archive_transaction`)** | History immutable |
| `POST /api/v1/transactions/<pk>/archive/` | `TransactionViewSet.archive` | `archive_transaction` | Reverses posted entry + audits |
| `POST /api/v1/transactions/<pk>/restore/` | `TransactionViewSet.restore` | `restore_transaction` | Reposts & audits |
| `GET /api/v1/transactions/<pk>/audit/` | `TransactionViewSet.audit` | `get_transaction_audit` | Immutable revision trail |
| `GET, POST /api/v1/transfers/` | `TransferViewSet` | `list_transfers`, `create_transfer` | Atomic same & cross-currency transfer |
| `GET /api/v1/transfers/<pk>/` | `TransferViewSet.retrieve` | `get_transfer` | Transfer detail |
| `POST /api/v1/transfers/<pk>/archive/` | `TransferViewSet.archive` | `archive_transfer` | Repairs `Transfer.id` vs `Transaction.id` bug |
| `GET, POST, PATCH /api/v1/savings-goals/` | `SavingsGoalViewSet` | `list_savings_goals`, `create_savings_goal`, `update_savings_goal` | Delete blocked if contributions exist |
| `POST /api/v1/savings-goals/<pk>/archive/`, `restore/` | `SavingsGoalViewSet` | `archive_savings_goal`, `restore_savings_goal` | Soft archive/restore |
| `GET, POST /api/v1/savings-goals/<pk>/contributions/` | `SavingsGoalViewSet.contributions` | `list_savings_contributions`, `record_savings_contribution` | Unified capacity & pending checks |
| `GET /api/v1/savings-goals/<pk>/projection/` | `SavingsGoalViewSet.projection` | `get_savings_projection` | Exact completion estimate |
| `GET, POST, PATCH /api/v1/debts/` | `LiabilityViewSet` | `list_liabilities`, `create_liability`, `update_liability` | Links `current_journal_entry`; safe delete guard |
| `POST /api/v1/debts/<pk>/archive/`, `restore/` | `LiabilityViewSet` | `archive_liability`, `restore_liability` | Soft archive/restore |
| `GET, POST /api/v1/debts/<pk>/repayments/` | `LiabilityViewSet.repayments` | `list_debt_repayments`, `record_debt_repayment` | Principal/interest/fee split + linked JE |
| `GET, POST /api/v1/debts/<pk>/interest/` | `LiabilityViewSet.interest` | `list_debt_interest`, `record_accrued_interest` | Accrued interest posting |
| `GET /api/v1/debts/<pk>/projection/` | `LiabilityViewSet.projection` | `get_debt_projection` | Exact Decimal simple/compound amortization |
| `GET, PATCH /api/v1/emergency-fund/`, `POST .../projection/` | `EmergencyFund*View` | `get_emergency_fund_status`, `update_emergency_fund_config`, `get_emergency_fund_projection` | Repairs multi-currency FX conversion |
| `GET /api/v1/net-worth/`, `history/` | `NetWorth*View` | `get_net_worth`, `get_net_worth_history` | Snapshot invalidates on `ledger_seq` + `rate_set_hash` |
| `GET /api/v1/reports/{income,expenses,categories,cashflow,trends}/` | `*ReportView` | `get_income_report`, `get_expense_report`, `get_category_report`, `get_cash_flow_report`, `get_trends_report`, `get_budget_report`, `get_savings_report`, `get_debt_report` | Repairs cross-currency conversion & reconciliation scope |
| `GET /api/v1/safe-to-spend/` | `SafeToSpendView` | `get_safe_to_spend` | Repairs double-counting & archived pending leak |
| `GET /api/v1/daily-allowance/` | `DailyAllowanceView` | `get_daily_allowance` | Repairs currency conversion & period alignment |
| `GET, POST, PATCH, DELETE /api/v1/recurring-obligations/` | `RecurringObligationViewSet` | `list_recurring_obligations`, `create_recurring_obligation`, `update_recurring_obligation`, `delete_recurring_obligation` | Wired to Safe-to-Spend UI |
| `GET, PATCH /api/v1/me/`, `GET, PATCH /api/v1/workspace/`, `GET /api/v1/workspace/summary/` | `MeView`, `Workspace*View` | `get_app_info`, `initialize_workspace`, `get_workspace_settings`, `update_workspace_settings`, `get_storage_diagnostics` | Local profile + workspace settings |
| `GET, PUT /api/v1/dashboard/`, `layout/`, `layout/reset/` | `Dashboard*View` | `get_dashboard`, `get_dashboard_layout`, `save_dashboard_layout`, `reset_dashboard_layout` | Single-round-trip IPC dashboard |
| `GET, POST, PUT /api/v1/notifications/*` | `Notification*View` | `list_notifications`, `get_unread_count`, `mark_notification_read`, `mark_all_notifications_read`, `evaluate_notifications`, `get_notification_preferences`, `update_notification_preferences` | Native desktop notification bridge |
| `GET, POST /api/v1/exports/*`, `GET /api/v1/privacy/data-map/` | `Export*View`, `DataMapView` | `export_data` (CSV/XLSX/PDF/JSON), `get_storage_diagnostics` | Replaces broken `export.py` & `reauth` gate |
| `POST, GET, DELETE /api/v1/privacy/deletion-requests/*` | `*DeletionView` | `reset_local_data` (with pre-reset backup option) | Replaces online 7-day deletion queue |
| *(New in 1.0.0)* | *(N/A)* | `list_currencies`, `upsert_currency`, `list_exchange_rates`, `upsert_exchange_rate`, `get_insights`, `create_backup`, `verify_backup`, `restore_backup`, `list_backups`, `delete_backup`, `get_backup_settings`, `update_backup_settings`, `preview_legacy_migration`, `execute_legacy_migration`, `set_app_lock`, `unlock_app`, `disable_app_lock` | Desktop-first backup, migration, FX, insights & lock |

---

## 3. 0.1.0 Accounting & Implementation Defects Register (Verified in Audit)

Every defect below was observed directly in the 0.1.0 codebase and **must be fixed in the 1.0.0 Rust financial engine**:

1. **Cross-currency raw addition in Reports (`backend/apps/analytics/reports.py:65-115, 152-177, 232-280, 327-350`)**: `compute_ledger_reconciliation`, `get_income_expense_report`, `get_category_report`, and `get_cash_flow_statement` sum USD and KHR `amount_minor` values directly without currency filtering or FX conversion.
2. **Cross-currency raw addition in Daily Allowance (`backend/apps/analytics/daily_allowance.py:85-133`)**: Sums `rem_minor` across all flexible budgets regardless of currency; ignores `period_kind` parameter; omits negative deficits while zeroing allowance.
3. **Cross-currency raw addition in Emergency Fund (`backend/apps/analytics/emergency_fund.py:160-244`)**: Sums `ESSENTIAL` expenses across all currencies without FX conversion; reads `current_savings_minor` without converting to `config.currency_code`; hardcodes `$` in conflict text.
4. **Wrong attribute & missing currency filter in Tag Analytics & Budgets (`backend/apps/tags/services/analytics.py:34,47-55`, `backend/apps/budgets/api/views.py:125`)**: Reads non-existent `workspace.default_currency_code` (field is `reporting_currency_id`) and sums mixed currencies when `currency` param is omitted.
5. **Cross-currency raw addition in Transaction Selectors (`backend/apps/transactions/selectors.py:20-46`)**: `expense_total` and `income_total` aggregate `Posting.amount_minor` across all currencies.
6. **Silent 1:1 FX Fallback (`backend/apps/analytics/net_worth.py:223`, `safe_to_spend.py:119,157,178,204,223`, `dashboard.py:137`)**: Falls back to `1.0` when `ExchangeRate` is missing, corrupting totals instead of isolating/flagging unconverted currencies.
7. **Safe-to-Spend Double-Counting & Archived Pending Leak (`backend/apps/analytics/safe_to_spend.py:142,162-180,209-225`)**: `RecurringObligation(kind="savings_plan")` defaults `is_reserved=True`, causing it to be deducted in both `reserved_bills` and `planned_savings`; pending query omits `is_archived=False`; `account_balance` omits `as_of=today`.
8. **Report Reconciliation Scope Mismatch (`backend/apps/analytics/reports.py:79-117`)**: `ledger_expense` includes debt interest, bank fees, and FX/transfer fees while `reported_expense` sums only `TransactionType.EXPENSE`, producing false drift.
9. **Credit Card / Liability Opening Balance Sign Bug (`backend/apps/transactions/services/opening.py:79-93`)**: Always debits (`+`) the account ledger account even when `nature == "liability"`, causing Net Worth (`-postings_balance`) to treat opening credit card debt as `0`.
10. **Debt Transactions Unlinked from Ledger Entries (`backend/apps/debts/services.py:200-213, 389-402`)**: Disbursement and repayment `Transaction`s do not set `current_journal_entry`; archiving leaves ledger postings unreversed, and `destroy` leaves orphaned active `LedgerAccount`s.
11. **Transaction Update Type/Tag/Status Gaps (`backend/apps/transactions/services/update.py`, `transactions/api/views.py`)**: `partial_update` ignores `tags` and `status`; patching a `TRANSFER`, `OPENING_BALANCE`, or `DEBT_REPAYMENT` reverses its entry and never reposts it.
12. **Category Archival Reassignment Ledger Drift (`backend/apps/categories/services.py:97-98`)**: Updates `Transaction.category` without moving postings from the old category `LedgerAccount` to the target category `LedgerAccount`.
13. **Transfer Archive PK/Tenant Bug & Clamped FX Gain (`backend/apps/transactions/services/transfer.py`, `transfer_views.py:90`)**: `TransferViewSet.archive` passes `Transfer.id` into `archive_transfer` expecting `Transaction.id` without workspace scoping; `create_transfer` ignores `allows_negative_balance` and clamps FX gain to `0`.
14. **Savings Strategy & Allocation Divergence (`backend/apps/savings/services.py`, `selectors.py`, `dashboard.py:287`, `evaluators.py:206`)**: `get_goal_progress` ignores `linked_account` balance; dashboard/evaluators sum `SavingsContribution` instead of `SavingsAllocation`; `TRANSFER_IN`/`ADJUSTMENT` skip capacity checks.
15. **Net Worth Snapshot Cache & FX Effect Gaps (`backend/apps/analytics/net_worth.py`)**: `rate_set_hash` never invalidates cached snapshots; `fx_effect_minor` is hardcoded `0`.
16. **Dashboard Recent Transactions Archived Leak (`backend/apps/workspaces/services/dashboard.py:315`)**: Query omits `is_archived=False`.
17. **Import Pipeline Bugs (`backend/apps/imports/services/duplicate.py:122`, `parser.py:159`, `commit.py:111-115`, `views.py:142`)**: Uses last `score` instead of `max_score`; strips `$` only (not `៛`); ignores category `kind`; `resolve` does not verify `candidate_id` belongs to `import_job`; frontend `imports-api.ts` uses raw `fetch` with wrong `localStorage` key.
18. **Privacy Export Crashes (`backend/apps/privacy/services/export.py:203-231`)**: Five `AttributeError` field-name mismatches (`b.amount`, `b.rollover`, `g.currency_id`, `d.currency_id`, `d.interest_rate_pct`); `zip` format emits JSON with CSV header.
19. **Privacy Account Deletion Crash (`backend/apps/privacy/services/deletion.py:166`)**: `workspace.delete()` fails against `on_delete=PROTECT` and PostgreSQL immutability triggers.
20. **Cross-Workspace FK Leak (`backend/apps/analytics/api/serializers.py:225`)**: `RecurringObligationSerializer` allows referencing `account`/`category` IDs outside caller workspace.
21. **Frontend Desktop/Offline Gaps**: Google Fonts CDN & Google GSI `<script>`, unvirtualized/unpaginated `TransactionsTable`, eager route imports (no `React.lazy`), hardcoded `$` / `/ 100` minor-unit assumptions in secondary cards, undefined CSS token `--surface-muted` and utility classes.
