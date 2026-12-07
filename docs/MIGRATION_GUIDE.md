# Legacy 0.1.0 → 1.0.0 Migration Guide

XakuFinance **1.0.0** includes a built-in, integrity-verified importer for migrating financial history from XakuFinance **0.1.0** (Django + PostgreSQL) into the encrypted SQLCipher desktop database.

---

## 1. Export Format (`xakufinance-legacy-export-v1`)

XakuFinance 1.0.0 expects a JSON bundle conforming to `xakufinance-legacy-export-v1`, generated offline from a 0.1.0 PostgreSQL deployment via the 0.1.0 `export_legacy_v1` management command before decommissioning the web stack:

```bash
python manage.py export_legacy_v1 --all-workspaces --output xakufinance_0_1_0.json
```

The bundle encapsulates 27 domain entity collections per workspace alongside deterministic counts and per-account/per-currency balance checksums:

- Workspace settings, user display profile, and customizable `dashboard_layout`
- Reference `currencies` and `exchange_rates`
- `accounts`, `categories`, `tags`
- Double-entry `ledger_accounts`, `journal_entries`, and `postings`
- `transactions`, `transaction_splits`, `transaction_tags`, `transaction_audits`, `opening_balances`, and `transfers`
- `financial_periods`, `budgets`, `budget_periods`, and `budget_rollovers`
- `savings_goals`, `savings_contributions`, and `savings_allocations`
- `liabilities`, `debt_repayments`, and `debt_interest_records`
- `emergency_fund_configs`, `net_worth_snapshots`, `recurring_obligations`, `notifications`, and `notification_preferences`

> **Single-user desktop rule:** Online identity tables (`identity_user`, `user_sessions`, `two_factor_config`, `social_identities`, `recovery_codes`) are excluded intentionally. Single-user desktop startup requires no login.

---

## 2. How to Migrate in XakuFinance 1.0.0

You can run the migration wizard in two places:

1. **First-run Welcome screen:** Choose **Migrate from XakuFinance 0.1.0**.
2. **Existing workspace Settings → Storage & Maintenance:** Open **Migrate from XakuFinance 0.1.0** (`LegacyMigrationDialog`).

### Step-by-step workflow

1. **Select & Preview (`preview_legacy_migration`):** Select your `.json` file via the native file picker. Rust validates the `xakufinance-legacy-export-v1` envelope, inspects entity counts, checks whether the local database already contains workspace data, and renders a verification summary without touching your live database.
2. **Pre-migration Safety Recovery Backup:** If a local workspace already exists, XakuFinance automatically writes an encrypted pre-migration recovery snapshot into `backups/recovery/` before swapping databases.
3. **Isolated Staging Import (`execute_legacy_migration`):**
   - Creates an encrypted temporary SQLCipher staging database (`schema_version = 2`) under `temporary/`.
   - Runs schema migrations (`0001_initial_schema`, `0002_performance_indexes`) inside a single transaction.
   - Imports all 27 tables cleanly while preserving UUIDs, timestamps, exact `amount_minor` integers, `ExchangeRate` decimals, and `ledger_seq`.
   - **Repairs 0.1.0 Defect #10 (`backfill_legacy_debt_journal_links`):** Re-links legacy `debt_disbursement` and `debt_repayment` transactions whose `current_journal_entry_id` was left NULL in 0.1.0 to their authoritative `JournalEntry` rows so future edits, archives, and ledger reconciliations remain exact.
4. **Verification Gates (Abort on Any Mismatch):**
   - SQLite `PRAGMA integrity_check` / `quick_check` (`ok`) and `PRAGMA foreign_key_check` (`0` violations).
   - Double-entry ledger reconciliation (`reconcile_ledger`): every posted journal entry sums to `0` per currency and `0.00` ledger drift across all accounts.
   - Record count comparison against every entity type declared in the export checksums.
   - Per-account/per-currency balance parity check against exported checksums.
5. **Atomic Swap (`replace_database_atomically`) & Lock Reload:** Closes active read/write handles, replaces `data/finance.db`, reloads `AppLockState` (always unlocked cleanly if no local lock config was set), and invalidates frontend caches.

---

## 3. Guarantees & Rollback Safety

- **Zero partial writes:** If checksum verification, foreign-key validation, or ledger reconciliation fails at any stage, the temporary staging file is discarded and the live `data/finance.db` remains completely untouched.
- **No external runtime required:** Once exported to JSON, XakuFinance 1.0.0 imports 0.1.0 history 100% natively in Rust without Python or PostgreSQL installed.
- **Verification tests:** Covered by `src-tauri/tests/legacy_migration.rs` (3 integration tests covering full parity on `tests/fixtures/legacy_export_v1_sample.json`, tampered checksum rejection, and non-destructive recovery backup on overwrite).
