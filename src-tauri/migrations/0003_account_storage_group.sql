-- XakuFinance 1.0.0 Money Storage Grouping
-- Distinguishes bank accounts in phone apps, physical bank cards outside phone, and manual cash.
-- Nullable for backwards compatibility with existing rows & legacy exports; domain infers default when NULL.

ALTER TABLE account ADD COLUMN storage_group TEXT
    CHECK (storage_group IS NULL OR storage_group IN ('bank_phone', 'bank_card', 'cash_manual', 'other'));
