# Tauri IPC Specification — XakuFinance 1.0.0

XakuFinance **1.0.0** communicates exclusively over **Tauri 2 typed IPC commands** (`invoke` via [`frontend/src/lib/ipc/client.ts`](../../frontend/src/lib/ipc/client.ts)), eliminating all HTTP endpoints, cookies, JWT headers, and CORS layers.

---

## 1. Error Envelope (`AppError` / `IpcErrorPayload`)

Every Rust command returns `AppResult<T>` (`Result<T, AppError>`). Failures serialize into structured JSON matching:

```json
{
  "code": "VALIDATION_ERROR | NOT_FOUND | CONFLICT | ENCRYPTION_ERROR | DATABASE_ERROR | INTERNAL_ERROR",
  "message": "Human-readable actionable explanation",
  "field": "optional_field_name",
  "details": { "optional": "context" }
}
```

---

## 2. Registered IPC Commands (112 Commands)

Defined in [`src-tauri/src/lib.rs`](../../src-tauri/src/lib.rs):

### System & Initialization (`commands::system`)
- `get_app_info` — Returns app version, SQLCipher version, schema version, local `data_dir`, workspace initialization flag, and App Lock state.
- `health_check` — Verifies `PRAGMA cipher_version`, `PRAGMA quick_check`, `PRAGMA foreign_keys`, `WAL` mode, and `synchronous = FULL`.
- `initialize_workspace` — Creates single local workspace, seeded system ledger accounts, profile preferences, and default dashboard layout atomically.

### Currencies & Exchange Rates (`commands::currency`)
- `list_currencies`, `upsert_currency` — Manages USD, KHR, and user-configurable ISO-4217 currencies with exact `minor_unit` precision (`0..=4`).
- `list_exchange_rates`, `upsert_exchange_rate` — Stores persisted `ExchangeRate` history (`numeric` string decimals, explicit source and effective date); never falls back 1:1 on missing pairs.

### Accounts (`commands::accounts`)
- `list_accounts`, `get_account` — Returns active/archived accounts with ledger-derived balances (`SUM(posting.amount_minor)`).
- `create_account`, `update_account` — Creates `account` + owning `ledger_account` (+ optional `opening_balance`).
- `archive_account`, `restore_account` — Soft archival preserving ledger history.
- `set_opening_balance` — Posts/replaces equity opening balance (`opening_balance` transaction type, respecting asset debit vs liability credit sign conventions).

### Categories & Tags (`commands::categories`, `commands::tags`)
- `list_categories`, `create_category`, `update_category`, `archive_category` — 2-level income/expense taxonomy; archival reassigns transactions and updates `posting` ledger accounts atomically.
- `list_tags`, `create_tag`, `update_tag`, `delete_tag`, `get_tag_analytics` — Cross-cutting labels and spending necessity breakdowns (`essential`, `important`, `lifestyle`, `unplanned`) cleanly filtered by currency.

### Transactions & Ledger (`commands::transactions`)
- `list_transactions` — Keyset-paginated (`(occurred_on, id)`) and SQL-filtered query backing the virtualized desktop table.
- `get_transaction` — Full transaction detail including splits, tags, and revision counter.
- `create_transaction`, `update_transaction` — Atomic write creating `JournalEntry` + balanced `Posting` rows, `TransactionSplit` checks (`SUM(splits) == amount_minor`), optimistic locking (`expected_version`), reversal + repost on completed edits, and append-only `txn_transaction_audit`.
- `archive_transaction`, `restore_transaction`, `get_transaction_audit`
- `reconcile_ledger` — Audits zero-sum per-currency balancing and account balance parity across the workspace.

### Internal Transfers (`commands::transfers`)
- `list_transfers`, `get_transfer`, `create_transfer`, `archive_transfer` — Atomic same-currency or cross-currency transfers routing conversion residuals through per-currency FX clearing ledger accounts, enforcing `allows_negative_balance`, and reversing cleanly via `Transfer` linkage.

### Financial Periods & Budgets (`commands::budgets`)
- `list_financial_periods`, `create_financial_period`
- `list_budgets`, `create_budget`, `update_budget`, `archive_budget`
- `list_budget_periods`, `close_budget_period`, `get_budget_overview` — Batched spending calculation and positive-only rollover with optional rollover cap.

### Savings Goals (`commands::savings`)
- `list_savings_goals`, `create_savings_goal`, `update_savings_goal`, `archive_savings_goal`, `restore_savings_goal`
- `list_savings_contributions`, `record_savings_contribution`, `get_savings_projection` — Supports both `linked_account` and `earmark` modes with available-balance capacity caps (`SUM(allocated) <= spendable_balance - pending_outflows`).

### Debts & Liabilities (`commands::debts`)
- `list_liabilities`, `create_liability`, `update_liability`, `archive_liability`, `restore_liability`
- `list_debt_repayments`, `record_debt_repayment` — Principal/interest/fee split entries linked via `current_journal_entry_id`.
- `list_debt_interest`, `record_accrued_interest`, `get_debt_projection` — Simple/compound `rust_decimal` amortization schedule.

### Financial Intelligence & Analytics (`commands::analytics`, `commands::reports`, `commands::insights`, `commands::dashboard`)
- `list_recurring_obligations`, `create_recurring_obligation`, `update_recurring_obligation`, `delete_recurring_obligation`
- `get_net_worth`, `get_net_worth_history` — Ledger-derived assets minus liabilities cached by `(ledger_seq, rate_set_hash)` with `fx_effect_minor`.
- `get_safe_to_spend`, `get_daily_allowance`
- `get_emergency_fund_status`, `update_emergency_fund_config`, `get_emergency_fund_projection`
- `get_income_report`, `get_expense_report`, `get_category_report`, `get_cash_flow_report`, `get_trends_report`, `get_budget_report`, `get_savings_report`, `get_debt_report`
- `get_insights` — Offline deterministic anomaly, budget burn-rate, savings pace, and debt payoff insights.
- `get_dashboard`, `get_dashboard_layout`, `save_dashboard_layout`, `reset_dashboard_layout`

### Notifications & Desktop Settings (`commands::notifications`, `commands::settings`)
- `list_notifications`, `get_unread_count`, `mark_notification_read`, `mark_all_notifications_read`, `get_notification_preferences`, `update_notification_preferences`, `evaluate_notifications`
- `get_workspace_settings`, `update_workspace_settings`, `get_workspace_summary`, `get_storage_diagnostics`, `reset_local_data`
- `get_app_lock_status`, `set_app_lock`, `unlock_app`, `lock_app_now`, `disable_app_lock`

### Import, Export, Migration & Backup (`commands::imports`, `commands::exports`, `commands::migration`, `commands::backup`)
- `preview_import_file`, `stage_import`, `list_import_jobs`, `list_import_records`, `resolve_import_duplicate`, `commit_import_job`, `cancel_import_job`
- `export_data`, `list_exports`. Exports can accept `input.transaction_filters` with the same filters as `list_transactions`. The export starts at the first matching row and includes every page. Existing `start` and `end` dates apply when their corresponding transaction date filters are omitted.
- `preview_legacy_migration`, `execute_legacy_migration`
- `create_backup`, `verify_backup`, `restore_backup`, `list_backups`, `delete_backup`, `get_backup_settings`, `update_backup_settings`, `run_scheduled_backup_if_due`
