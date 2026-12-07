-- XakuFinance 1.0.0 Performance & Covering Indexes for 100k–1M+ Transaction Scale

CREATE INDEX IF NOT EXISTS ix_posting_cov_la_je_amt
    ON posting(ledger_account_id, journal_entry_id, amount_minor);

CREATE INDEX IF NOT EXISTS ix_posting_cov_je_la_curr_amt
    ON posting(journal_entry_id, ledger_account_id, currency_code, amount_minor);

CREATE INDEX IF NOT EXISTS ix_journal_entry_cov_stat_date_id
    ON journal_entry(status, effective_date, id);

CREATE INDEX IF NOT EXISTS ix_journal_entry_cov_id_stat_date
    ON journal_entry(id, status, effective_date);

CREATE INDEX IF NOT EXISTS ix_txn_report_cov
    ON txn_transaction(is_archived, status, transaction_type, occurred_on, is_split, currency_code, amount_minor, category_id);

CREATE INDEX IF NOT EXISTS ix_txn_splits_only_cov
    ON txn_transaction(transaction_type, occurred_on, currency_code, id)
    WHERE is_archived = 0 AND status = 'completed' AND is_split = 1;
