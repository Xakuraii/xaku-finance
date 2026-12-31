-- Migration 0005: Additive UX upgrade columns (safe on existing vaults)
-- 1. Custom money storage label on accounts (beyond Phone App / Physical Card / Cash Manual)
ALTER TABLE account ADD COLUMN custom_group_label TEXT;

-- 2. Recurring flag and extended period label (daily/weekly/monthly/yearly/custom) on budgets
ALTER TABLE budget ADD COLUMN is_recurring INTEGER NOT NULL DEFAULT 1;
ALTER TABLE budget ADD COLUMN display_period_kind TEXT;

-- 3. Saving method (piggy_bank/earmark/bank_savings), bank fee %, funding source, and loss tracking on savings goals
ALTER TABLE savings_goal ADD COLUMN saving_method TEXT NOT NULL DEFAULT 'earmark';
ALTER TABLE savings_goal ADD COLUMN bank_fee_percent TEXT;
ALTER TABLE savings_goal ADD COLUMN funding_mode TEXT NOT NULL DEFAULT 'from_system';
ALTER TABLE savings_goal ADD COLUMN lost_amount_minor INTEGER NOT NULL DEFAULT 0;

-- 4. Funding source on borrow/lend records (from_system vs direct_opening)
ALTER TABLE liability ADD COLUMN funding_mode TEXT NOT NULL DEFAULT 'from_system';
