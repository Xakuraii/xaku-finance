# Database Design — XakuFinance 1.0.0

**Status:** Implemented and verified (`schema_version = 2`).  
**Engine:** Embedded SQLite 3 + **SQLCipher 4** (AES-256 via `rusqlite` `bundled-sqlcipher-vendored-openssl`).  
**Storage Path:** `%LOCALAPPDATA%\XakuFinance\data\finance.db`  
**Migration Sources:** [`src-tauri/migrations/0001_initial_schema.sql`](../../src-tauri/migrations/0001_initial_schema.sql), [`src-tauri/migrations/0002_performance_indexes.sql`](../../src-tauri/migrations/0002_performance_indexes.sql).

---

## 1. Runtime Connection & PRAGMA Configuration

Configured automatically in [`DatabaseManager::open_configured_connection`](../../src-tauri/src/database/connection.rs):

| Setting | Value | Purpose |
|---|---|---|
| `PRAGMA key` | `"x'<64-hex-chars>'"` | 256-bit key retrieved from Windows Credential Manager (`KeyStore`) |
| `PRAGMA cipher_version` | Verified non-empty | Refuses startup if unencrypted SQLite fallback occurs |
| `PRAGMA cipher_compatibility` | `4` | SQLCipher 4 KDF/HMAC standard compatibility |
| `PRAGMA journal_mode` | `WAL` | Concurrent reads alongside serialized writer transactions |
| `PRAGMA synchronous` | `FULL` | Crash-safe fsync durability on every commit |
| `PRAGMA foreign_keys` | `ON` | Strict relational integrity enforcement |
| `PRAGMA busy_timeout` | `5000` | 5-second lock contention backoff |
| `PRAGMA cache_size` | `-131072` | 128 MB per-connection B-tree page cache in RAM |
| `PRAGMA temp_store` | `MEMORY` | Keeps temporary sorts and query plans off disk |
| Reader handle | Persistent `PRAGMA query_only = ON` | Eliminates per-read SQLCipher KDF setup overhead |

---

## 2. Schema Catalogue (28 Tables)

### Workspace, Currency & Configuration
- `ref_currency` — ISO-4217 code, name, symbol, `minor_unit` (`0..=4`), seeded with `USD` and `KHR`.
- `workspace` — Single local workspace (`reporting_currency`, `locale`, `timezone`, `theme`, `week_start`, monotonic `ledger_seq`).
- `dashboard_layout` — Ordered visible widget registry JSON (`9` built-in widgets).
- `app_settings` — Key-value configuration JSON (`app_lock` Argon2id config, `backup_settings`).
- `exchange_rate` — Historical FX rates (`base_currency`, `quote_currency`, exact decimal string `rate`, `effective_date`, `source`), unique on `(base_currency, quote_currency, effective_date, source)`.

### Core Financial & Double-Entry Ledger
- `account` — Financial accounts (`checking`, `savings`, `cash`, `credit_card`, `loan`, `investment`, `other`), `allows_negative_balance`, `is_spendable`, soft archival.
- `category` — 2-level hierarchy (`income`/`expense`, optional `parent_id`, unique `lower(name)` per parent/kind).
- `tag` — User & system labels (`uq_tag_lower_name`).
- `ledger_account` — Internal accounting endpoints (`asset`, `liability`, `equity`, `income`, `expense`), owned 1:1 by accounts, liabilities, categories, or system clearing entities.
- `journal_entry` — Immutable financial event header (`status`: `pending | posted | reversed | cancelled`, `ledger_seq`, `reversed_by_id`).
- `posting` — Signed `amount_minor` integer ledger lines (`debit +`, `credit -`) bound strictly to a `ledger_account` and `currency_code`.
- `txn_transaction` — User-facing transaction aggregate (`income`, `expense`, `transfer`, `opening_balance`, `debt_disbursement`, `debt_repayment`, `adjustment`), optimistic lock `version`, linked `current_journal_entry_id`.
- `txn_transaction_split`, `txn_transaction_tag`, `txn_transaction_audit` — Category splits, tag/necessity attachments, and append-only JSON audit revisions.
- `opening_balance`, `transfer` — Specialized domain detail tables linked 1:1 to `txn_transaction` and `journal_entry`.

### Planning, Goals & Liabilities
- `financial_period`, `budget`, `budget_period`, `budget_rollover`
- `savings_goal`, `savings_contribution`, `savings_allocation`
- `liability`, `debt_repayment`, `debt_interest_record`
- `emergency_fund_config`, `net_worth_snapshot`, `recurring_obligation`

### Operations, Notifications & Portability
- `notification`, `notification_preference`, `notification_delivery`
- `import_job`, `import_record`, `duplicate_candidate`
- `export_job`, `backup_record`, `restore_record`

---

## 3. Immutability Triggers (`0001_initial_schema.sql`)

Enforced directly in SQLite so neither application code nor direct SQL can tamper with posted accounting records:

1. `trg_reject_posted_je_delete` — Blocks `DELETE` on `journal_entry`.
2. `trg_reject_posted_je_update` — Blocks mutating immutable fields of non-`pending` `journal_entry` rows (only allowing setting `reversed_by_id` / transitioning status via reversal rules).
3. `trg_reject_posting_update` & `trg_reject_posting_delete` — Forbids `UPDATE` or `DELETE` on `posting` rows unconditionally.
4. `trg_assert_posting_currency` — Rejects any `posting` whose `currency_code` differs from its target `ledger_account.currency_code`.
5. `trg_reject_audit_update` & `trg_reject_audit_delete` — Keeps `txn_transaction_audit` strictly append-only.

---

## 4. Performance Covering & Partial Indexes (`0002_performance_indexes.sql`)

Added in Schema v2 for index-only analytical and ledger scans across 10k–1M row datasets:

- `ix_posting_cov_la_je_amt` (`posting(ledger_account_id, journal_entry_id, amount_minor)`)
- `ix_posting_cov_je_la_curr_amt` (`posting(journal_entry_id, ledger_account_id, currency_code, amount_minor)`)
- `ix_journal_entry_cov_stat_date_id` (`journal_entry(status, occurred_on, id)`)
- `ix_journal_entry_cov_id_stat_date` (`journal_entry(id, status, occurred_on)`)
- `ix_txn_report_cov` (`txn_transaction(is_archived, status, txn_type, occurred_on, currency_code, amount_minor, category_id, has_splits, id)`)
- `ix_txn_splits_only_cov` (`txn_transaction(is_archived, status, txn_type, occurred_on, currency_code, id) WHERE has_splits = 1`)
