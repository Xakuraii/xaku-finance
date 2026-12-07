-- XakuFinance 1.0.0 Initial Embedded SQLite + SQLCipher Schema
-- Money values are stored strictly as INTEGER minor units (no REAL/FLOAT for money).

-- ============================================================================
-- 1. Reference & Workspace Configuration
-- ============================================================================

CREATE TABLE IF NOT EXISTS ref_currency (
    code        TEXT PRIMARY KEY CHECK (length(code) = 3 AND code GLOB '[A-Z][A-Z][A-Z]'),
    name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    symbol      TEXT NOT NULL CHECK (length(trim(symbol)) > 0),
    minor_unit  INTEGER NOT NULL CHECK (minor_unit BETWEEN 0 AND 4),
    is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

INSERT OR IGNORE INTO ref_currency (code, name, symbol, minor_unit, is_active) VALUES
    ('USD', 'United States Dollar', '$', 2, 1),
    ('KHR', 'Cambodian Riel', '៛', 2, 1);

CREATE TABLE IF NOT EXISTS workspace (
    id                      TEXT PRIMARY KEY,
    name                    TEXT NOT NULL CHECK (length(trim(name)) > 0),
    display_name            TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
    reporting_currency_code TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    locale                  TEXT NOT NULL DEFAULT 'en-US',
    timezone                TEXT NOT NULL DEFAULT 'UTC',
    theme                   TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark', 'system')),
    week_start              INTEGER NOT NULL DEFAULT 1 CHECK (week_start BETWEEN 1 AND 7),
    ledger_seq              INTEGER NOT NULL DEFAULT 0 CHECK (ledger_seq >= 0),
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dashboard_layout (
    id          TEXT PRIMARY KEY,
    widgets     TEXT NOT NULL, -- JSON array
    version     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    updated_at  TEXT NOT NULL,
    CHECK (json_valid(widgets) AND json_type(widgets) = 'array')
);

CREATE TABLE IF NOT EXISTS app_settings (
    key         TEXT PRIMARY KEY,
    value_json  TEXT NOT NULL CHECK (json_valid(value_json)),
    updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exchange_rate (
    id              TEXT PRIMARY KEY,
    base_code       TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    quote_code      TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    rate            TEXT NOT NULL, -- Exact Decimal string (> 0, up to 10 dp)
    effective_date  TEXT NOT NULL, -- YYYY-MM-DD
    source          TEXT NOT NULL CHECK (source IN ('manual', 'provider', 'transfer')),
    created_at      TEXT NOT NULL,
    CHECK (base_code <> quote_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_exchange_rate_lookup
    ON exchange_rate(base_code, quote_code, effective_date, source);
CREATE INDEX IF NOT EXISTS ix_exchange_rate_lookup
    ON exchange_rate(base_code, quote_code, effective_date DESC);

-- ============================================================================
-- 2. Financial Core (Accounts, Categories, Tags, Double-Entry Ledger)
-- ============================================================================

CREATE TABLE IF NOT EXISTS account (
    id                      TEXT PRIMARY KEY,
    name                    TEXT NOT NULL CHECK (length(trim(name)) > 0),
    account_type            TEXT NOT NULL CHECK (account_type IN (
                                'checking', 'savings', 'cash', 'ewallet',
                                'credit_card', 'investment', 'other'
                            )),
    currency_code           TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    nature                  TEXT NOT NULL CHECK (nature IN ('asset', 'liability')),
    description             TEXT,
    is_spendable            INTEGER NOT NULL DEFAULT 0 CHECK (is_spendable IN (0, 1)),
    allows_negative_balance INTEGER NOT NULL DEFAULT 0 CHECK (allows_negative_balance IN (0, 1)),
    display_order           INTEGER NOT NULL DEFAULT 0,
    opened_on               TEXT NOT NULL, -- YYYY-MM-DD
    is_archived             INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    archived_at             TEXT,
    archive_reason          TEXT,
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL,
    CHECK (account_type <> 'savings' OR is_spendable = 0),
    CHECK (account_type <> 'credit_card' OR nature = 'liability')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_account_active_lower_name
    ON account(lower(name)) WHERE is_archived = 0;
CREATE INDEX IF NOT EXISTS ix_account_arch_order
    ON account(is_archived, display_order, name);

CREATE TABLE IF NOT EXISTS category (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    kind        TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    parent_id   TEXT REFERENCES category(id) ON DELETE RESTRICT,
    icon        TEXT,
    color       TEXT,
    is_system   INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    archived_at TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_category_kind_name_parent
    ON category(kind, lower(name), COALESCE(parent_id, ''));
CREATE INDEX IF NOT EXISTS ix_category_kind_arch_sort
    ON category(kind, is_archived, sort_order, name);

CREATE TABLE IF NOT EXISTS tag (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color       TEXT,
    is_system   INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tag_lower_name
    ON tag(lower(name));

CREATE TABLE IF NOT EXISTS ledger_account (
    id              TEXT PRIMARY KEY,
    kind            TEXT NOT NULL CHECK (kind IN ('asset', 'liability', 'equity', 'income', 'expense')),
    code            TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL CHECK (length(trim(name)) > 0),
    currency_code   TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    is_system       INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    owner_type      TEXT,
    owner_id        TEXT,
    is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    CHECK (is_system = 0 OR owner_id IS NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ledger_account_owner
    ON ledger_account(owner_type, owner_id) WHERE owner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ledger_account_kind_active
    ON ledger_account(kind, is_active);

CREATE TABLE IF NOT EXISTS journal_entry (
    id                   TEXT PRIMARY KEY,
    entry_type           TEXT NOT NULL CHECK (entry_type IN (
                             'income', 'expense', 'transfer', 'opening_balance',
                             'debt_disbursement', 'debt_repayment', 'adjustment', 'reversal'
                         )),
    status               TEXT NOT NULL CHECK (status IN ('pending', 'posted', 'reversed', 'cancelled')),
    effective_date       TEXT NOT NULL, -- YYYY-MM-DD
    posted_at            TEXT,
    source_type          TEXT NOT NULL,
    source_id            TEXT,
    description          TEXT,
    fx_snapshot          TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(fx_snapshot)),
    reverses_entry_id    TEXT REFERENCES journal_entry(id) ON DELETE RESTRICT,
    reversed_by_entry_id TEXT REFERENCES journal_entry(id) ON DELETE RESTRICT,
    ledger_seq           INTEGER NOT NULL UNIQUE CHECK (ledger_seq > 0),
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    CHECK (status <> 'reversed' OR reversed_by_entry_id IS NOT NULL),
    CHECK (status <> 'posted' OR posted_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_journal_entry_stat_date
    ON journal_entry(status, effective_date);
CREATE INDEX IF NOT EXISTS ix_journal_entry_source
    ON journal_entry(source_type, source_id);

CREATE TABLE IF NOT EXISTS posting (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    journal_entry_id    TEXT NOT NULL REFERENCES journal_entry(id) ON DELETE RESTRICT,
    ledger_account_id   TEXT NOT NULL REFERENCES ledger_account(id) ON DELETE RESTRICT,
    currency_code       TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    amount_minor        INTEGER NOT NULL CHECK (amount_minor <> 0),
    memo                TEXT,
    created_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_posting_acc_entry
    ON posting(ledger_account_id, journal_entry_id);
CREATE INDEX IF NOT EXISTS ix_posting_entry
    ON posting(journal_entry_id);
CREATE INDEX IF NOT EXISTS ix_posting_curr
    ON posting(currency_code);

-- ============================================================================
-- 3. Transactions, Splits, Tags, Audits, Opening Balances & Transfers
-- ============================================================================

CREATE TABLE IF NOT EXISTS txn_transaction (
    id                          TEXT PRIMARY KEY,
    account_id                  TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    currency_code               TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    transaction_type            TEXT NOT NULL CHECK (transaction_type IN (
                                    'income', 'expense', 'transfer', 'opening_balance',
                                    'debt_disbursement', 'debt_repayment', 'adjustment'
                                )),
    status                      TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'cancelled')),
    amount_minor                INTEGER NOT NULL CHECK (amount_minor > 0),
    occurred_on                 TEXT NOT NULL, -- YYYY-MM-DD
    title                       TEXT NOT NULL CHECK (length(trim(title)) > 0),
    description                 TEXT,
    notes                       TEXT,
    merchant                    TEXT,
    category_id                 TEXT REFERENCES category(id) ON DELETE RESTRICT,
    necessity                   TEXT CHECK (necessity IS NULL OR necessity IN ('essential', 'important', 'lifestyle', 'unplanned')),
    is_split                    INTEGER NOT NULL DEFAULT 0 CHECK (is_split IN (0, 1)),
    version                     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    current_journal_entry_id    TEXT REFERENCES journal_entry(id) ON DELETE RESTRICT,
    counterparty_transaction_id TEXT REFERENCES txn_transaction(id) ON DELETE RESTRICT,
    is_archived                 INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    archived_at                 TEXT,
    created_at                  TEXT NOT NULL,
    updated_at                  TEXT NOT NULL,
    CHECK (
        transaction_type NOT IN ('income', 'expense')
        OR category_id IS NOT NULL
        OR is_split = 1
    ),
    CHECK (is_split = 0 OR category_id IS NULL)
);

CREATE INDEX IF NOT EXISTS ix_txn_arch_date_id
    ON txn_transaction(is_archived, occurred_on DESC, created_at DESC, id);
CREATE INDEX IF NOT EXISTS ix_txn_acc_arch_date
    ON txn_transaction(account_id, is_archived, occurred_on DESC);
CREATE INDEX IF NOT EXISTS ix_txn_cat_date
    ON txn_transaction(category_id, occurred_on);
CREATE INDEX IF NOT EXISTS ix_txn_stat_arch
    ON txn_transaction(status, is_archived);
CREATE INDEX IF NOT EXISTS ix_txn_type_stat_arch_date
    ON txn_transaction(transaction_type, status, is_archived, occurred_on);

CREATE TABLE IF NOT EXISTS txn_transaction_split (
    id              TEXT PRIMARY KEY,
    transaction_id  TEXT NOT NULL REFERENCES txn_transaction(id) ON DELETE CASCADE,
    category_id     TEXT NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
    amount_minor    INTEGER NOT NULL CHECK (amount_minor > 0),
    memo            TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_txn_split_tx_cat
    ON txn_transaction_split(transaction_id, category_id);
CREATE INDEX IF NOT EXISTS ix_txn_split_cat
    ON txn_transaction_split(category_id);

CREATE TABLE IF NOT EXISTS txn_transaction_tag (
    transaction_id  TEXT NOT NULL REFERENCES txn_transaction(id) ON DELETE CASCADE,
    tag_id          TEXT NOT NULL REFERENCES tag(id) ON DELETE RESTRICT,
    PRIMARY KEY (transaction_id, tag_id)
);

CREATE INDEX IF NOT EXISTS ix_txn_tag_tag_tx
    ON txn_transaction_tag(tag_id, transaction_id);

CREATE TABLE IF NOT EXISTS txn_transaction_audit (
    id              TEXT PRIMARY KEY,
    transaction_id  TEXT NOT NULL REFERENCES txn_transaction(id) ON DELETE CASCADE,
    revision        INTEGER NOT NULL CHECK (revision >= 1),
    reason          TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    changed_fields  TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(changed_fields)),
    before_json     TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(before_json)),
    after_json      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(after_json)),
    created_at      TEXT NOT NULL,
    UNIQUE (transaction_id, revision)
);

CREATE INDEX IF NOT EXISTS ix_txn_audit_tx_rev
    ON txn_transaction_audit(transaction_id, revision);

CREATE TABLE IF NOT EXISTS opening_balance (
    id              TEXT PRIMARY KEY,
    transaction_id  TEXT NOT NULL UNIQUE REFERENCES txn_transaction(id) ON DELETE CASCADE,
    account_id      TEXT NOT NULL UNIQUE REFERENCES account(id) ON DELETE RESTRICT,
    as_of           TEXT NOT NULL, -- YYYY-MM-DD
    created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transfer (
    id                          TEXT PRIMARY KEY,
    transaction_id              TEXT NOT NULL UNIQUE REFERENCES txn_transaction(id) ON DELETE CASCADE,
    source_account_id           TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    destination_account_id      TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    source_amount_minor         INTEGER NOT NULL CHECK (source_amount_minor > 0),
    destination_amount_minor    INTEGER NOT NULL CHECK (destination_amount_minor > 0),
    rate                        TEXT NOT NULL,
    reference_rate              TEXT,
    conversion_fee_minor        INTEGER NOT NULL DEFAULT 0 CHECK (conversion_fee_minor >= 0),
    conversion_fee_category_id  TEXT REFERENCES category(id) ON DELETE RESTRICT,
    transfer_fee_minor          INTEGER NOT NULL DEFAULT 0 CHECK (transfer_fee_minor >= 0),
    transfer_fee_category_id    TEXT REFERENCES category(id) ON DELETE RESTRICT,
    notes                       TEXT,
    created_at                  TEXT NOT NULL,
    updated_at                  TEXT NOT NULL,
    CHECK (source_account_id <> destination_account_id)
);

-- ============================================================================
-- 4. Budgets, Periods, Savings, Debts, Analytics & Recurring Obligations
-- ============================================================================

CREATE TABLE IF NOT EXISTS financial_period (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    kind        TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN ('calendar_month', 'calendar_week', 'calendar_year', 'custom')),
    start_date  TEXT NOT NULL,
    end_date    TEXT NOT NULL,
    is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    CHECK (end_date >= start_date),
    UNIQUE (kind, start_date, end_date)
);

CREATE TABLE IF NOT EXISTS budget (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL CHECK (length(trim(name)) > 0),
    category_id         TEXT NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
    currency_code       TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    period_type         TEXT NOT NULL DEFAULT 'monthly' CHECK (period_type IN ('monthly', 'weekly', 'custom')),
    custom_period_id    TEXT REFERENCES financial_period(id) ON DELETE RESTRICT,
    base_amount_minor   INTEGER NOT NULL CHECK (base_amount_minor >= 0),
    rollover_enabled    INTEGER NOT NULL DEFAULT 0 CHECK (rollover_enabled IN (0, 1)),
    rollover_cap_minor  INTEGER CHECK (rollover_cap_minor IS NULL OR rollover_cap_minor >= 0),
    is_flexible         INTEGER NOT NULL DEFAULT 1 CHECK (is_flexible IN (0, 1)),
    warn_at_percent     TEXT NOT NULL DEFAULT '80.00',
    alert_at_percent    TEXT NOT NULL DEFAULT '100.00',
    is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    starts_on           TEXT NOT NULL,
    ends_on             TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    CHECK (ends_on IS NULL OR ends_on >= starts_on),
    CHECK (period_type <> 'custom' OR custom_period_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_budget_arch_type
    ON budget(is_archived, period_type);

CREATE TABLE IF NOT EXISTS budget_period (
    id                  TEXT PRIMARY KEY,
    budget_id           TEXT NOT NULL REFERENCES budget(id) ON DELETE RESTRICT,
    period_start        TEXT NOT NULL,
    period_end          TEXT NOT NULL,
    base_amount_minor   INTEGER NOT NULL CHECK (base_amount_minor >= 0),
    rollover_in_minor   INTEGER NOT NULL DEFAULT 0 CHECK (rollover_in_minor >= 0),
    spent_minor         INTEGER NOT NULL DEFAULT 0 CHECK (spent_minor >= 0),
    rollover_out_minor  INTEGER NOT NULL DEFAULT 0 CHECK (rollover_out_minor >= 0),
    status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    ledger_seq          INTEGER NOT NULL DEFAULT 0 CHECK (ledger_seq >= 0),
    computed_at         TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    UNIQUE (budget_id, period_start),
    CHECK (period_end >= period_start),
    CHECK (status <> 'closed' OR computed_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_budget_period_stat_end
    ON budget_period(status, period_end);

CREATE TABLE IF NOT EXISTS budget_rollover (
    id                  TEXT PRIMARY KEY,
    budget_period_id    TEXT NOT NULL UNIQUE REFERENCES budget_period(id) ON DELETE RESTRICT,
    source_period_id    TEXT NOT NULL REFERENCES budget_period(id) ON DELETE RESTRICT,
    amount_minor        INTEGER NOT NULL CHECK (amount_minor >= 0),
    computed_at         TEXT NOT NULL,
    CHECK (budget_period_id <> source_period_id)
);

CREATE TABLE IF NOT EXISTS savings_goal (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL CHECK (length(trim(name)) > 0),
    target_amount_minor INTEGER NOT NULL CHECK (target_amount_minor > 0),
    currency_code       TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    target_date         TEXT,
    linked_account_id   TEXT REFERENCES account(id) ON DELETE RESTRICT,
    strategy            TEXT NOT NULL DEFAULT 'linked_account' CHECK (strategy IN ('linked_account', 'earmark')),
    status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'paused', 'archived')),
    notes               TEXT,
    is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    achieved_at         TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    CHECK (strategy <> 'linked_account' OR linked_account_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_savings_goal_status_date
    ON savings_goal(status, target_date);

CREATE TABLE IF NOT EXISTS savings_contribution (
    id                      TEXT PRIMARY KEY,
    goal_id                 TEXT NOT NULL REFERENCES savings_goal(id) ON DELETE RESTRICT,
    account_id              TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    transfer_transaction_id TEXT REFERENCES txn_transaction(id) ON DELETE RESTRICT,
    kind                    TEXT NOT NULL CHECK (kind IN ('transfer_in', 'earmark', 'adjustment', 'withdrawal')),
    amount_minor            INTEGER NOT NULL CHECK (amount_minor <> 0),
    currency_code           TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    occurred_on             TEXT NOT NULL,
    note                    TEXT,
    created_at              TEXT NOT NULL,
    CHECK (kind <> 'transfer_in' OR (transfer_transaction_id IS NOT NULL AND amount_minor > 0)),
    CHECK (kind <> 'withdrawal' OR amount_minor < 0),
    CHECK (kind NOT IN ('earmark', 'adjustment') OR transfer_transaction_id IS NULL)
);

CREATE INDEX IF NOT EXISTS ix_savings_contrib_goal_date
    ON savings_contribution(goal_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS ix_savings_contrib_acct_date
    ON savings_contribution(account_id, occurred_on DESC);

CREATE TABLE IF NOT EXISTS savings_allocation (
    id              TEXT PRIMARY KEY,
    goal_id         TEXT NOT NULL REFERENCES savings_goal(id) ON DELETE RESTRICT,
    account_id      TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    allocated_minor INTEGER NOT NULL DEFAULT 0 CHECK (allocated_minor >= 0),
    currency_code   TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    UNIQUE (goal_id, account_id)
);

CREATE INDEX IF NOT EXISTS ix_savings_alloc_acct
    ON savings_allocation(account_id);

CREATE TABLE IF NOT EXISTS liability (
    id                          TEXT PRIMARY KEY,
    name                        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    liability_type              TEXT NOT NULL DEFAULT 'personal_loan' CHECK (liability_type IN (
                                    'personal_loan', 'student_loan', 'credit_card',
                                    'mortgage', 'family_loan', 'other'
                                )),
    currency_code               TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    original_principal_minor    INTEGER NOT NULL CHECK (original_principal_minor > 0),
    interest_rate               TEXT,
    interest_type               TEXT NOT NULL DEFAULT 'none' CHECK (interest_type IN ('none', 'simple', 'compound')),
    lender                      TEXT,
    due_day                     INTEGER CHECK (due_day IS NULL OR (due_day BETWEEN 1 AND 31)),
    next_due_date               TEXT,
    linked_account_id           TEXT REFERENCES account(id) ON DELETE RESTRICT,
    ledger_account_id           TEXT NOT NULL UNIQUE REFERENCES ledger_account(id) ON DELETE RESTRICT,
    status                      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paid_off', 'archived')),
    is_archived                 INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    notes                       TEXT,
    created_at                  TEXT NOT NULL,
    updated_at                  TEXT NOT NULL,
    CHECK (interest_type = 'none' OR interest_rate IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_liability_status_due
    ON liability(status, next_due_date);

CREATE TABLE IF NOT EXISTS debt_repayment (
    id              TEXT PRIMARY KEY,
    liability_id    TEXT NOT NULL REFERENCES liability(id) ON DELETE RESTRICT,
    transaction_id  TEXT NOT NULL UNIQUE REFERENCES txn_transaction(id) ON DELETE RESTRICT,
    principal_minor INTEGER NOT NULL DEFAULT 0 CHECK (principal_minor >= 0),
    interest_minor  INTEGER NOT NULL DEFAULT 0 CHECK (interest_minor >= 0),
    fee_minor       INTEGER NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
    currency_code   TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    paid_on         TEXT NOT NULL,
    note            TEXT,
    created_at      TEXT NOT NULL,
    CHECK (principal_minor > 0 OR interest_minor > 0 OR fee_minor > 0)
);

CREATE INDEX IF NOT EXISTS ix_debt_repay_liab_date
    ON debt_repayment(liability_id, paid_on DESC);

CREATE TABLE IF NOT EXISTS debt_interest_record (
    id                      TEXT PRIMARY KEY,
    liability_id            TEXT NOT NULL REFERENCES liability(id) ON DELETE RESTRICT,
    period_start            TEXT NOT NULL,
    period_end              TEXT NOT NULL,
    amount_minor            INTEGER NOT NULL CHECK (amount_minor > 0),
    rate_used               TEXT,
    interest_type           TEXT NOT NULL DEFAULT 'simple' CHECK (interest_type IN ('none', 'simple', 'compound')),
    posted_transaction_id   TEXT REFERENCES txn_transaction(id) ON DELETE RESTRICT,
    note                    TEXT,
    created_at              TEXT NOT NULL,
    CHECK (period_end >= period_start)
);

CREATE INDEX IF NOT EXISTS ix_debt_interest_liab_end
    ON debt_interest_record(liability_id, period_end DESC);

CREATE TABLE IF NOT EXISTS emergency_fund_config (
    id                              TEXT PRIMARY KEY,
    target_months                   INTEGER NOT NULL DEFAULT 6 CHECK (target_months > 0),
    designated_account_id           TEXT REFERENCES account(id) ON DELETE SET NULL,
    designated_goal_id              TEXT REFERENCES savings_goal(id) ON DELETE SET NULL,
    monthly_expense_override_minor  INTEGER CHECK (monthly_expense_override_minor IS NULL OR monthly_expense_override_minor > 0),
    currency_code                   TEXT NOT NULL DEFAULT 'USD' REFERENCES ref_currency(code) ON DELETE RESTRICT,
    updated_at                      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS net_worth_snapshot (
    id                      TEXT PRIMARY KEY,
    as_of_date              TEXT NOT NULL,
    reporting_currency_code TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    assets_minor            INTEGER NOT NULL CHECK (assets_minor >= 0),
    liabilities_minor       INTEGER NOT NULL CHECK (liabilities_minor >= 0),
    net_worth_minor         INTEGER NOT NULL CHECK (net_worth_minor = assets_minor - liabilities_minor),
    fx_effect_minor         INTEGER NOT NULL DEFAULT 0,
    breakdown               TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(breakdown)),
    rate_policy             TEXT NOT NULL DEFAULT 'period_end',
    rate_set_hash           TEXT NOT NULL DEFAULT '',
    ledger_seq              INTEGER NOT NULL CHECK (ledger_seq >= 0),
    computed_at             TEXT NOT NULL,
    UNIQUE (as_of_date, reporting_currency_code)
);

CREATE INDEX IF NOT EXISTS ix_nw_snapshot_date
    ON net_worth_snapshot(as_of_date DESC);

CREATE TABLE IF NOT EXISTS recurring_obligation (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL CHECK (length(trim(name)) > 0),
    kind            TEXT NOT NULL DEFAULT 'bill' CHECK (kind IN ('bill', 'subscription', 'reserved', 'savings_plan')),
    amount_minor    INTEGER NOT NULL CHECK (amount_minor > 0),
    currency_code   TEXT NOT NULL REFERENCES ref_currency(code) ON DELETE RESTRICT,
    account_id      TEXT REFERENCES account(id) ON DELETE SET NULL,
    category_id     TEXT REFERENCES category(id) ON DELETE SET NULL,
    cadence         TEXT NOT NULL DEFAULT 'monthly' CHECK (cadence IN ('weekly', 'monthly', 'quarterly', 'yearly', 'one_off')),
    next_due_date   TEXT NOT NULL,
    is_reserved     INTEGER NOT NULL DEFAULT 1 CHECK (is_reserved IN (0, 1)),
    auto_post       INTEGER NOT NULL DEFAULT 0 CHECK (auto_post IN (0, 1)),
    is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    notes           TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_obligation_active_due
    ON recurring_obligation(is_active, next_due_date);

-- ============================================================================
-- 5. Notifications, Imports, Exports & Backups
-- ============================================================================

CREATE TABLE IF NOT EXISTS notification (
    id          TEXT PRIMARY KEY,
    category    TEXT NOT NULL CHECK (category IN ('security', 'budget', 'bill', 'savings', 'report', 'system')),
    severity    TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    data        TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data)),
    dedupe_key  TEXT NOT NULL UNIQUE,
    read_at     TEXT,
    created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_notif_read_created
    ON notification(read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_preference (
    id                  TEXT PRIMARY KEY,
    category            TEXT NOT NULL UNIQUE CHECK (category IN ('security', 'budget', 'bill', 'savings', 'report', 'system')),
    in_app              INTEGER NOT NULL DEFAULT 1 CHECK (in_app IN (0, 1)),
    desktop_push        INTEGER NOT NULL DEFAULT 1 CHECK (desktop_push IN (0, 1)),
    threshold_percent   TEXT,
    quiet_hours_start   TEXT,
    quiet_hours_end     TEXT,
    digest              TEXT NOT NULL DEFAULT 'immediate',
    locked              INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),
    updated_at          TEXT NOT NULL,
    CHECK (category <> 'security' OR (in_app = 1 AND locked = 1))
);

CREATE TABLE IF NOT EXISTS notification_delivery (
    id              TEXT PRIMARY KEY,
    notification_id TEXT NOT NULL REFERENCES notification(id) ON DELETE CASCADE,
    channel         TEXT NOT NULL CHECK (channel IN ('in_app', 'desktop')),
    status          TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('queued', 'sent', 'failed', 'suppressed')),
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    sent_at         TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    UNIQUE (notification_id, channel)
);

CREATE TABLE IF NOT EXISTS import_job (
    id              TEXT PRIMARY KEY,
    account_id      TEXT NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
    file_name       TEXT NOT NULL,
    file_format     TEXT NOT NULL DEFAULT 'csv' CHECK (file_format IN ('csv', 'xlsx', 'xls')),
    source_hash     TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN (
                        'uploaded', 'validating', 'validated', 'awaiting_review',
                        'committing', 'completed', 'failed', 'cancelled'
                    )),
    mapping         TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(mapping)),
    row_count       INTEGER NOT NULL DEFAULT 0,
    valid_count     INTEGER NOT NULL DEFAULT 0,
    invalid_count   INTEGER NOT NULL DEFAULT 0,
    duplicate_count INTEGER NOT NULL DEFAULT 0,
    imported_count  INTEGER NOT NULL DEFAULT 0,
    error_summary   TEXT,
    finished_at     TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_record (
    id              TEXT PRIMARY KEY,
    import_job_id   TEXT NOT NULL REFERENCES import_job(id) ON DELETE CASCADE,
    row_number      INTEGER NOT NULL,
    raw             TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(raw)),
    normalized      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(normalized)),
    fingerprint     TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN (
                        'valid', 'invalid', 'duplicate_exact', 'duplicate_potential',
                        'skipped', 'imported'
                    )),
    action          TEXT NOT NULL DEFAULT 'import' CHECK (action IN ('import', 'skip')),
    errors          TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(errors)),
    transaction_id  TEXT REFERENCES txn_transaction(id) ON DELETE SET NULL,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    UNIQUE (import_job_id, row_number)
);

CREATE TABLE IF NOT EXISTS duplicate_candidate (
    id                      TEXT PRIMARY KEY,
    import_record_id        TEXT NOT NULL REFERENCES import_record(id) ON DELETE CASCADE,
    existing_transaction_id TEXT NOT NULL REFERENCES txn_transaction(id) ON DELETE RESTRICT,
    score                   TEXT NOT NULL,
    reasons                 TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(reasons)),
    decision                TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'import', 'skip')),
    decided_at              TEXT,
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL,
    UNIQUE (import_record_id, existing_transaction_id)
);

CREATE TABLE IF NOT EXISTS export_job (
    id              TEXT PRIMARY KEY,
    scope           TEXT NOT NULL,
    format          TEXT NOT NULL CHECK (format IN ('json', 'csv', 'xlsx', 'pdf')),
    status          TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
    file_path       TEXT,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    error_message   TEXT,
    completed_at    TEXT,
    created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_record (
    id                  TEXT PRIMARY KEY,
    backup_type         TEXT NOT NULL CHECK (backup_type IN ('manual', 'daily', 'weekly', 'monthly', 'pre_restore', 'pre_migration', 'pre_update', 'exit')),
    file_path           TEXT NOT NULL,
    file_size_bytes     INTEGER NOT NULL DEFAULT 0,
    sha256              TEXT NOT NULL,
    is_encrypted        INTEGER NOT NULL DEFAULT 1 CHECK (is_encrypted IN (0, 1)),
    is_portable         INTEGER NOT NULL DEFAULT 1 CHECK (is_portable IN (0, 1)),
    schema_version      INTEGER NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'failed')),
    status              TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
    error_message       TEXT,
    created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS restore_record (
    id                  TEXT PRIMARY KEY,
    source_path         TEXT NOT NULL,
    backup_id           TEXT,
    pre_restore_path    TEXT,
    status              TEXT NOT NULL CHECK (status IN ('completed', 'failed', 'rolled_back')),
    error_message       TEXT,
    created_at          TEXT NOT NULL
);

-- ============================================================================
-- 6. Immutability & Financial Integrity Triggers
-- ============================================================================

CREATE TRIGGER IF NOT EXISTS trg_reject_posted_je_delete
BEFORE DELETE ON journal_entry
FOR EACH ROW
WHEN OLD.status IN ('posted', 'reversed')
BEGIN
    SELECT RAISE(ABORT, 'Posted or reversed journal entries cannot be deleted');
END;

CREATE TRIGGER IF NOT EXISTS trg_reject_posted_je_update
BEFORE UPDATE ON journal_entry
FOR EACH ROW
WHEN OLD.status = 'reversed'
   OR (
       OLD.status = 'posted'
       AND NOT (
           NEW.status = 'reversed'
           AND NEW.reversed_by_entry_id IS NOT NULL
           AND NEW.entry_type = OLD.entry_type
           AND NEW.effective_date = OLD.effective_date
           AND NEW.ledger_seq = OLD.ledger_seq
           AND NEW.source_type = OLD.source_type
           AND COALESCE(NEW.source_id, '') = COALESCE(OLD.source_id, '')
       )
   )
BEGIN
    SELECT RAISE(ABORT, 'Posted journal entries are immutable except for reversal linkage');
END;

CREATE TRIGGER IF NOT EXISTS trg_reject_posting_update
BEFORE UPDATE ON posting
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Postings are append-only and cannot be modified');
END;

CREATE TRIGGER IF NOT EXISTS trg_reject_posting_delete
BEFORE DELETE ON posting
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Postings are append-only and cannot be deleted');
END;

CREATE TRIGGER IF NOT EXISTS trg_assert_posting_currency
BEFORE INSERT ON posting
FOR EACH ROW
WHEN NEW.currency_code <> (
    SELECT currency_code FROM ledger_account WHERE id = NEW.ledger_account_id
)
BEGIN
    SELECT RAISE(ABORT, 'Posting currency must match ledger account currency');
END;

CREATE TRIGGER IF NOT EXISTS trg_reject_audit_update
BEFORE UPDATE ON txn_transaction_audit
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Transaction audit logs are append-only and cannot be modified');
END;

CREATE TRIGGER IF NOT EXISTS trg_reject_audit_delete
BEFORE DELETE ON txn_transaction_audit
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Transaction audit logs are append-only and cannot be deleted');
END;
