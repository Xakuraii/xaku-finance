-- XakuFinance 1.0.0 Personal Borrow / Lend Direction Support
-- Distinguishes money borrowed by the user ('borrow') vs money lent to friends/others ('lend').
-- Nullable for backwards compatibility; NULL defaults to 'borrow' in domain logic.

ALTER TABLE liability ADD COLUMN direction TEXT
    CHECK (direction IS NULL OR direction IN ('borrow', 'lend'));
