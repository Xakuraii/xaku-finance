use std::collections::HashMap;

use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::Serialize;

use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone)]
pub struct PostingSpec {
    pub ledger_account_id: String,
    pub currency_code: String,
    pub amount_minor: i64,
    pub memo: Option<String>,
}

#[derive(Debug, Clone)]
pub struct EntrySpec {
    pub entry_type: String,
    pub status: String,
    pub effective_date: NaiveDate,
    pub source_type: String,
    pub source_id: Option<String>,
    pub description: Option<String>,
    pub fx_snapshot: serde_json::Value,
    pub reverses_entry_id: Option<String>,
    pub postings: Vec<PostingSpec>,
}

#[derive(Debug, Clone, Serialize)]
pub struct JournalEntryRecord {
    pub id: String,
    pub entry_type: String,
    pub status: String,
    pub effective_date: String,
    pub posted_at: Option<String>,
    pub source_type: String,
    pub source_id: Option<String>,
    pub description: Option<String>,
    pub ledger_seq: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReconciliationReport {
    pub balanced: bool,
    pub checked_entries: usize,
    pub checked_postings: usize,
    pub checked_transactions: usize,
    pub drift_details: Vec<String>,
}

/// Idempotently provision system ledger accounts for a given currency (`equity:*`, `fx_*`).
pub fn ensure_system_ledger_accounts(tx: &Transaction<'_>, currency_code: &str) -> AppResult<()> {
    let now = Utc::now().to_rfc3339();
    let specs = [
        (
            "equity",
            format!("equity:opening_balance:{currency_code}"),
            format!("Opening Balance Equity ({currency_code})"),
        ),
        (
            "equity",
            format!("equity:adjustment:{currency_code}"),
            format!("Adjustment Equity ({currency_code})"),
        ),
        (
            "equity",
            format!("fx_clearing:{currency_code}"),
            format!("FX Clearing ({currency_code})"),
        ),
        (
            "equity",
            format!("fx_gain_loss:{currency_code}"),
            format!("FX Gain/Loss ({currency_code})"),
        ),
    ];

    for (kind, code, name) in specs {
        let id = uuid::Uuid::new_v4().to_string();
        tx.execute(
            "INSERT OR IGNORE INTO ledger_account
                (id, kind, code, name, currency_code, is_system, owner_type, owner_id, is_active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 1, NULL, NULL, 1, ?6, ?6);",
            params![id, kind, code, name, currency_code, now],
        )?;
    }
    Ok(())
}

pub fn get_system_ledger_account_id(
    tx: &Transaction<'_>,
    prefix: &str,
    currency_code: &str,
) -> AppResult<String> {
    let code = format!("{prefix}:{currency_code}");
    let existing: Option<String> = tx
        .query_row(
            "SELECT id FROM ledger_account WHERE code = ?1;",
            params![code],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(id) = existing {
        return Ok(id);
    }
    ensure_system_ledger_accounts(tx, currency_code)?;
    tx.query_row(
        "SELECT id FROM ledger_account WHERE code = ?1;",
        params![code],
        |r| r.get(0),
    )
    .map_err(Into::into)
}

pub fn get_or_create_account_ledger_account(
    tx: &Transaction<'_>,
    account_id: &str,
    nature: &str,
    name: &str,
    currency_code: &str,
) -> AppResult<String> {
    let existing: Option<String> = tx
        .query_row(
            "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
            params![account_id],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(id) = existing {
        return Ok(id);
    }

    let kind = if nature == "liability" {
        "liability"
    } else {
        "asset"
    };
    let code = format!("{kind}:{account_id}");
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    tx.execute(
        "INSERT INTO ledger_account
            (id, kind, code, name, currency_code, is_system, owner_type, owner_id, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, 'account', ?6, 1, ?7, ?7);",
        params![id, kind, code, name, currency_code, account_id, now],
    )?;
    Ok(id)
}

pub fn get_or_create_category_ledger_account(
    tx: &Transaction<'_>,
    category_id: &str,
    category_kind: &str,
    category_name: &str,
    currency_code: &str,
) -> AppResult<String> {
    let kind = if category_kind == "income" {
        "income"
    } else {
        "expense"
    };
    let code = format!("{kind}:{category_id}:{currency_code}");
    let existing: Option<String> = tx
        .query_row(
            "SELECT id FROM ledger_account WHERE code = ?1;",
            params![code],
            |r| r.get(0),
        )
        .optional()?;
    if let Some(id) = existing {
        return Ok(id);
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let full_name = format!("{category_name} ({currency_code})");
    tx.execute(
        "INSERT INTO ledger_account
            (id, kind, code, name, currency_code, is_system, owner_type, owner_id, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, NULL, NULL, 1, ?6, ?6);",
        params![id, kind, code, full_name, currency_code, now],
    )?;
    Ok(id)
}

/// Post an atomic double-entry journal entry, enforcing per-currency zero-sum and currency matching.
pub fn post_entry(tx: &Transaction<'_>, spec: EntrySpec) -> AppResult<JournalEntryRecord> {
    if spec.postings.is_empty() {
        return Err(AppError::validation(
            "Journal entry must contain at least one posting",
        ));
    }

    let mut sums_by_currency: HashMap<String, i128> = HashMap::new();

    for p in &spec.postings {
        if p.amount_minor == 0 {
            return Err(AppError::validation("Posting amount cannot be zero"));
        }

        let acc_currency: String = tx
            .query_row(
                "SELECT currency_code FROM ledger_account WHERE id = ?1;",
                params![p.ledger_account_id],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| {
                AppError::NotFound(format!("LedgerAccount {} not found", p.ledger_account_id))
            })?;

        if acc_currency != p.currency_code {
            return Err(AppError::validation(format!(
                "Posting currency {} does not match ledger account currency {acc_currency}",
                p.currency_code
            )));
        }

        let entry = sums_by_currency.entry(p.currency_code.clone()).or_insert(0);
        *entry += i128::from(p.amount_minor);
    }

    if spec.status == "posted" {
        for (curr, sum) in &sums_by_currency {
            if *sum != 0 {
                return Err(AppError::validation(format!(
                    "Unbalanced journal entry for currency {curr}: sum = {sum} (expected 0)"
                )));
            }
        }
    }

    // Atomically increment monotonic workspace ledger_seq.
    let ledger_seq: i64 = tx
        .query_row(
            "UPDATE workspace SET ledger_seq = ledger_seq + 1, updated_at = ?1 RETURNING ledger_seq;",
            params![Utc::now().to_rfc3339()],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| {
            AppError::Conflict("Workspace must be initialized before posting ledger entries".into())
        })?;

    let entry_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let posted_at = if spec.status == "posted" {
        Some(now.clone())
    } else {
        None
    };
    let effective_date_str = spec.effective_date.format("%Y-%m-%d").to_string();
    let fx_json = serde_json::to_string(&spec.fx_snapshot)
        .map_err(|e| AppError::Internal(format!("Serialize fx_snapshot: {e}")))?;

    tx.execute(
        "INSERT INTO journal_entry (
            id, entry_type, status, effective_date, posted_at,
            source_type, source_id, description, fx_snapshot,
            reverses_entry_id, reversed_by_entry_id, ledger_seq, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, NULL, ?11, ?12, ?12);",
        params![
            entry_id,
            spec.entry_type,
            spec.status,
            effective_date_str,
            posted_at,
            spec.source_type,
            spec.source_id,
            spec.description,
            fx_json,
            spec.reverses_entry_id,
            ledger_seq,
            now,
        ],
    )?;

    let mut stmt = tx.prepare(
        "INSERT INTO posting (journal_entry_id, ledger_account_id, currency_code, amount_minor, memo, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
    )?;
    for p in &spec.postings {
        stmt.execute(params![
            entry_id,
            p.ledger_account_id,
            p.currency_code,
            p.amount_minor,
            p.memo,
            now,
        ])?;
    }

    Ok(JournalEntryRecord {
        id: entry_id,
        entry_type: spec.entry_type,
        status: spec.status,
        effective_date: effective_date_str,
        posted_at,
        source_type: spec.source_type,
        source_id: spec.source_id,
        description: spec.description,
        ledger_seq,
    })
}

/// Reverse an existing `posted` journal entry by creating an exact negated reversal entry.
pub fn reverse_entry(
    tx: &Transaction<'_>,
    entry_id: &str,
    reason: &str,
) -> AppResult<JournalEntryRecord> {
    let row: Option<(String, String, String, Option<String>)> = tx
        .query_row(
            "SELECT status, effective_date, source_type, source_id
             FROM journal_entry WHERE id = ?1;",
            params![entry_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()?;

    let (status, effective_date_str, source_type, source_id) =
        row.ok_or_else(|| AppError::NotFound(format!("JournalEntry {entry_id} not found")))?;

    if status != "posted" {
        return Err(AppError::Conflict(format!(
            "Cannot reverse journal entry {entry_id} with status '{status}'"
        )));
    }

    let effective_date =
        NaiveDate::parse_from_str(&effective_date_str, "%Y-%m-%d").map_err(|e| {
            AppError::Database(format!("Invalid entry date '{effective_date_str}': {e}"))
        })?;

    let mut postings_stmt = tx.prepare(
        "SELECT ledger_account_id, currency_code, amount_minor, memo
         FROM posting WHERE journal_entry_id = ?1 ORDER BY id ASC;",
    )?;
    let orig_postings = postings_stmt
        .query_map(params![entry_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, Option<String>>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(postings_stmt);

    let negated: Vec<PostingSpec> = orig_postings
        .into_iter()
        .map(|(ledger_account_id, currency_code, amount_minor, memo)| {
            let neg = amount_minor
                .checked_neg()
                .ok_or_else(|| AppError::validation("Cannot negate minimum integer amount"))?;
            Ok(PostingSpec {
                ledger_account_id,
                currency_code,
                amount_minor: neg,
                memo: memo.or_else(|| Some(format!("Reversal: {reason}"))),
            })
        })
        .collect::<AppResult<Vec<_>>>()?;

    let reversal = post_entry(
        tx,
        EntrySpec {
            entry_type: "reversal".to_string(),
            status: "posted".to_string(),
            effective_date,
            source_type,
            source_id,
            description: Some(format!("Reversal: {reason}")),
            fx_snapshot: serde_json::json!({ "reverses": entry_id }),
            reverses_entry_id: Some(entry_id.to_string()),
            postings: negated,
        },
    )?;

    let now = Utc::now().to_rfc3339();
    tx.execute(
        "UPDATE journal_entry
         SET status = 'reversed', reversed_by_entry_id = ?1, updated_at = ?2
         WHERE id = ?3;",
        params![reversal.id, now, entry_id],
    )?;

    Ok(reversal)
}

/// Compute signed balance of a `ledger_account` from `posted` and `reversed` entries.
pub fn postings_balance(
    conn: &Connection,
    ledger_account_id: &str,
    as_of: Option<NaiveDate>,
) -> AppResult<i64> {
    let total: i64 = if let Some(d) = as_of {
        conn.query_row(
            "SELECT COALESCE(SUM(p.amount_minor), 0)
             FROM posting p
             JOIN journal_entry je ON je.id = p.journal_entry_id
             WHERE p.ledger_account_id = ?1
               AND je.status IN ('posted', 'reversed')
               AND je.effective_date <= ?2;",
            params![ledger_account_id, d.format("%Y-%m-%d").to_string()],
            |r| r.get(0),
        )?
    } else {
        let has_non_posted: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM journal_entry WHERE status IN ('pending', 'cancelled'));",
            [],
            |r| r.get(0),
        )?;
        if !has_non_posted {
            conn.query_row(
                "SELECT COALESCE(SUM(amount_minor), 0)
                 FROM posting
                 WHERE ledger_account_id = ?1;",
                params![ledger_account_id],
                |r| r.get(0),
            )?
        } else {
            conn.query_row(
                "SELECT COALESCE(SUM(p.amount_minor), 0)
                 FROM posting p
                 JOIN journal_entry je ON je.id = p.journal_entry_id
                 WHERE p.ledger_account_id = ?1
                   AND je.status IN ('posted', 'reversed');",
                params![ledger_account_id],
                |r| r.get(0),
            )?
        }
    };
    Ok(total)
}

/// Full double-entry reconciliation check across all journal entries, postings, splits, and transactions.
pub fn reconcile_ledger(conn: &Connection) -> AppResult<ReconciliationReport> {
    let mut drift_details = Vec::new();

    let checked_entries: usize = conn.query_row(
        "SELECT COUNT(*) FROM journal_entry WHERE status IN ('posted', 'reversed');",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;

    let checked_postings: usize =
        conn.query_row("SELECT COUNT(*) FROM posting;", [], |r| r.get::<_, i64>(0))? as usize;

    let checked_transactions: usize =
        conn.query_row("SELECT COUNT(*) FROM txn_transaction;", [], |r| {
            r.get::<_, i64>(0)
        })? as usize;

    // 1. Every posted/reversed journal entry balances to 0 per currency.
    let mut unbalanced_stmt = conn.prepare(
        "SELECT je.id, p.currency_code, SUM(p.amount_minor) AS net
         FROM journal_entry je
         JOIN posting p ON p.journal_entry_id = je.id
         WHERE je.status IN ('posted', 'reversed')
         GROUP BY je.id, p.currency_code
         HAVING net <> 0;",
    )?;
    let unbalanced = unbalanced_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (je_id, curr, net) in unbalanced {
        drift_details.push(format!(
            "JournalEntry {je_id} unbalanced in {curr}: sum = {net}"
        ));
    }

    // 2. Every posting currency matches its ledger_account currency.
    let mut mismatch_stmt = conn.prepare(
        "SELECT p.id, p.currency_code, la.currency_code
         FROM posting p
         JOIN ledger_account la ON la.id = p.ledger_account_id
         WHERE p.currency_code <> la.currency_code;",
    )?;
    let mismatches = mismatch_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (pid, p_curr, la_curr) in mismatches {
        drift_details.push(format!(
            "Posting {pid} currency {p_curr} != ledger_account currency {la_curr}"
        ));
    }

    // 3. Reversed entries cancel out exactly with their reversal entry.
    let mut rev_stmt = conn.prepare(
        "SELECT orig.id, orig.reversed_by_entry_id
         FROM journal_entry orig
         WHERE orig.status = 'reversed';",
    )?;
    let rev_pairs = rev_stmt
        .query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (orig_id, rev_id_opt) in rev_pairs {
        let Some(rev_id) = rev_id_opt else {
            drift_details.push(format!(
                "Reversed entry {orig_id} missing reversed_by_entry_id"
            ));
            continue;
        };
        let net_pairs: i64 = conn.query_row(
            "SELECT COUNT(*) FROM (
                SELECT ledger_account_id, currency_code, SUM(amount_minor) AS net
                FROM posting
                WHERE journal_entry_id IN (?1, ?2)
                GROUP BY ledger_account_id, currency_code
                HAVING net <> 0
            );",
            params![orig_id, rev_id],
            |r| r.get(0),
        )?;
        if net_pairs > 0 {
            drift_details.push(format!(
                "Reversed entry {orig_id} and reversal {rev_id} do not net to zero"
            ));
        }
    }

    // 4. Split transaction amounts must exactly match SUM(splits.amount_minor).
    let mut split_stmt = conn.prepare(
        "SELECT t.id, t.amount_minor, COALESCE(SUM(s.amount_minor), 0) AS split_sum
         FROM txn_transaction t
         LEFT JOIN txn_transaction_split s ON s.transaction_id = t.id
         WHERE t.is_split = 1
         GROUP BY t.id
         HAVING split_sum <> t.amount_minor;",
    )?;
    let bad_splits = split_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (tx_id, total, sum) in bad_splits {
        drift_details.push(format!(
            "Split transaction {tx_id} sum {sum} != amount_minor {total}"
        ));
    }

    // 5. Completed non-archived transactions must link to a posted journal entry;
    // pending/cancelled/archived transactions must NOT link to a posted journal entry.
    let bad_completed: i64 = conn.query_row(
        "SELECT COUNT(*)
         FROM txn_transaction t
         LEFT JOIN journal_entry je ON je.id = t.current_journal_entry_id
         WHERE t.status = 'completed' AND t.is_archived = 0
           AND (t.current_journal_entry_id IS NULL OR je.status <> 'posted');",
        [],
        |r| r.get(0),
    )?;
    if bad_completed > 0 {
        drift_details.push(format!(
            "{bad_completed} completed active transaction(s) lack a posted journal entry"
        ));
    }

    let bad_non_posted: i64 = conn.query_row(
        "SELECT COUNT(*)
         FROM txn_transaction t
         JOIN journal_entry je ON je.id = t.current_journal_entry_id
         WHERE (t.status <> 'completed' OR t.is_archived = 1)
           AND je.status = 'posted';",
        [],
        |r| r.get(0),
    )?;
    if bad_non_posted > 0 {
        drift_details.push(format!(
            "{bad_non_posted} pending/cancelled/archived transaction(s) still link to a posted entry"
        ));
    }

    Ok(ReconciliationReport {
        balanced: drift_details.is_empty(),
        checked_entries,
        checked_postings,
        checked_transactions,
        drift_details,
    })
}
