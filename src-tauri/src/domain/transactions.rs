use std::collections::{BTreeSet, HashMap};

use chrono::{NaiveDate, Utc};
use rusqlite::{params, types::Value, Connection, OptionalExtension, Transaction as SqlTx};
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::{
    get_or_create_account_ledger_account, get_or_create_category_ledger_account, post_entry,
    reverse_entry, EntrySpec, PostingSpec,
};
use crate::domain::money::{checked_add_minor, format_money, parse_money};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionSplitRecord {
    pub id: String,
    pub category_id: String,
    pub category_name: String,
    pub amount_minor: i64,
    pub amount: String,
    pub memo: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionRecord {
    pub id: String,
    pub account_id: String,
    pub account_name: String,
    pub currency: String,
    pub minor_unit: u8,
    pub transaction_type: String,
    pub status: String,
    pub amount_minor: i64,
    pub amount: String,
    pub occurred_on: String,
    pub title: String,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub merchant: Option<String>,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub necessity: Option<String>,
    pub is_split: bool,
    pub splits: Vec<TransactionSplitRecord>,
    pub tags: Vec<String>,
    pub version: i64,
    pub current_journal_entry_id: Option<String>,
    pub is_archived: bool,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionAuditRecord {
    pub id: String,
    pub transaction_id: String,
    pub revision: i64,
    pub reason: String,
    pub changed_fields: Vec<String>,
    pub before: serde_json::Value,
    pub after: serde_json::Value,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PaginatedTransactions {
    pub results: Vec<TransactionRecord>,
    pub next_cursor: Option<String>,
    pub has_more: bool,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TransactionFilters {
    pub account_id: Option<String>,
    pub category_id: Option<String>,
    pub transaction_type: Option<String>,
    pub status: Option<String>,
    pub necessity: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub tag: Option<String>,
    pub q: Option<String>,
    pub include_archived: Option<bool>,
    pub cursor: Option<String>,
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SplitInput {
    pub category_id: String,
    pub amount: String,
    pub memo: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTransactionInput {
    pub transaction_type: String,
    pub account_id: String,
    pub amount: String,
    pub currency: Option<String>,
    pub occurred_on: String,
    pub title: String,
    pub category_id: Option<String>,
    pub splits: Option<Vec<SplitInput>>,
    pub tags: Option<Vec<String>>,
    pub necessity: Option<String>,
    pub status: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub merchant: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTransactionInput {
    pub expected_version: i64,
    pub reason: String,
    pub amount: Option<String>,
    pub occurred_on: Option<String>,
    pub title: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub merchant: Option<String>,
    pub category_id: Option<String>,
    pub splits: Option<Vec<SplitInput>>,
    pub tags: Option<Vec<String>>,
    pub necessity: Option<String>,
    pub status: Option<String>,
}

fn validate_status(status: &str) -> AppResult<()> {
    match status {
        "pending" | "completed" | "cancelled" => Ok(()),
        _ => Err(AppError::validation_field(
            "status",
            "Status must be 'pending', 'completed', or 'cancelled'",
        )),
    }
}

fn validate_necessity(necessity: Option<&str>) -> AppResult<()> {
    if let Some(n) = necessity {
        if !matches!(n, "essential" | "important" | "lifestyle" | "unplanned") {
            return Err(AppError::validation_field(
                "necessity",
                "Necessity must be essential, important, lifestyle, or unplanned",
            ));
        }
    }
    Ok(())
}

fn parse_cursor(cursor: &str) -> AppResult<(String, String, String)> {
    let parts: Vec<&str> = cursor.splitn(3, '|').collect();
    if parts.len() != 3 || parts[0].is_empty() || parts[1].is_empty() || parts[2].is_empty() {
        return Err(AppError::validation_field(
            "cursor",
            "Invalid pagination cursor",
        ));
    }
    Ok((
        parts[0].to_string(),
        parts[1].to_string(),
        parts[2].to_string(),
    ))
}

fn hydrate_splits_and_tags(conn: &Connection, txs: &mut [TransactionRecord]) -> AppResult<()> {
    if txs.is_empty() {
        return Ok(());
    }

    let placeholders: String = (1..=txs.len())
        .map(|i| format!("?{i}"))
        .collect::<Vec<_>>()
        .join(",");
    let id_params: Vec<Value> = txs.iter().map(|t| Value::from(t.id.clone())).collect();
    let minor_by_tx: HashMap<String, u8> =
        txs.iter().map(|t| (t.id.clone(), t.minor_unit)).collect();

    // Batch-load splits
    let split_sql = format!(
        "SELECT s.transaction_id, s.id, s.category_id, c.name, s.amount_minor, s.memo
         FROM txn_transaction_split s
         JOIN category c ON c.id = s.category_id
         WHERE s.transaction_id IN ({placeholders})
         ORDER BY s.created_at ASC, s.id ASC;"
    );
    let mut split_stmt = conn.prepare(&split_sql)?;
    let mut splits_map: HashMap<String, Vec<TransactionSplitRecord>> = HashMap::new();
    let split_rows = split_stmt.query_map(rusqlite::params_from_iter(id_params.clone()), |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, i64>(4)?,
            r.get::<_, Option<String>>(5)?,
        ))
    })?;
    for row in split_rows {
        let (tx_id, id, category_id, category_name, amount_minor, memo) = row?;
        let m_unit = *minor_by_tx.get(&tx_id).unwrap_or(&2);
        splits_map
            .entry(tx_id)
            .or_default()
            .push(TransactionSplitRecord {
                id,
                category_id,
                category_name,
                amount_minor,
                amount: format_money(amount_minor, m_unit),
                memo,
            });
    }

    // Batch-load tags
    let tag_sql = format!(
        "SELECT tt.transaction_id, tg.name
         FROM txn_transaction_tag tt
         JOIN tag tg ON tg.id = tt.tag_id
         WHERE tt.transaction_id IN ({placeholders})
         ORDER BY tg.name ASC;"
    );
    let mut tag_stmt = conn.prepare(&tag_sql)?;
    let mut tags_map: HashMap<String, Vec<String>> = HashMap::new();
    let tag_rows = tag_stmt.query_map(rusqlite::params_from_iter(id_params), |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;
    for row in tag_rows {
        let (tx_id, tag_name) = row?;
        tags_map.entry(tx_id).or_default().push(tag_name);
    }

    for tx in txs.iter_mut() {
        if let Some(sp) = splits_map.remove(&tx.id) {
            tx.splits = sp;
        }
        if let Some(tgs) = tags_map.remove(&tx.id) {
            tx.tags = tgs;
        }
    }

    Ok(())
}

/// Paginated & filtered transaction query using keyset cursor pagination and batched hydration.
pub fn list_transactions(
    conn: &Connection,
    filters: &TransactionFilters,
) -> AppResult<PaginatedTransactions> {
    let limit = filters.limit.unwrap_or(50).clamp(1, 200);
    let fetch_limit = i64::try_from(limit + 1).unwrap_or(51);

    let mut clauses = Vec::new();
    let mut bind_vals: Vec<Value> = Vec::new();

    let include_archived = filters.include_archived.unwrap_or(false);
    if !include_archived {
        clauses.push("t.is_archived = 0".to_string());
    }

    if let Some(ref account_id) = filters.account_id {
        if !account_id.trim().is_empty() {
            bind_vals.push(Value::from(account_id.trim().to_string()));
            clauses.push(format!("t.account_id = ?{}", bind_vals.len()));
        }
    }

    if let Some(ref category_id) = filters.category_id {
        if !category_id.trim().is_empty() {
            bind_vals.push(Value::from(category_id.trim().to_string()));
            let idx = bind_vals.len();
            clauses.push(format!(
                "(t.category_id = ?{idx} OR EXISTS(SELECT 1 FROM txn_transaction_split s WHERE s.transaction_id = t.id AND s.category_id = ?{idx}))"
            ));
        }
    }

    if let Some(ref tx_type) = filters.transaction_type {
        let tt = tx_type.trim();
        if !tt.is_empty() {
            bind_vals.push(Value::from(tt.to_string()));
            clauses.push(format!("t.transaction_type = ?{}", bind_vals.len()));
        }
    }

    if let Some(ref status) = filters.status {
        if !status.trim().is_empty() {
            bind_vals.push(Value::from(status.trim().to_string()));
            clauses.push(format!("t.status = ?{}", bind_vals.len()));
        }
    }

    if let Some(ref necessity) = filters.necessity {
        if !necessity.trim().is_empty() {
            bind_vals.push(Value::from(necessity.trim().to_string()));
            clauses.push(format!("t.necessity = ?{}", bind_vals.len()));
        }
    }

    if let Some(ref from_date) = filters.from {
        if !from_date.trim().is_empty() {
            bind_vals.push(Value::from(from_date.trim().to_string()));
            clauses.push(format!("t.occurred_on >= ?{}", bind_vals.len()));
        }
    }

    if let Some(ref to_date) = filters.to {
        if !to_date.trim().is_empty() {
            bind_vals.push(Value::from(to_date.trim().to_string()));
            clauses.push(format!("t.occurred_on <= ?{}", bind_vals.len()));
        }
    }

    if let Some(ref tag) = filters.tag {
        if !tag.trim().is_empty() {
            bind_vals.push(Value::from(tag.trim().to_string()));
            let idx = bind_vals.len();
            clauses.push(format!(
                "EXISTS(SELECT 1 FROM txn_transaction_tag tt JOIN tag tg ON tg.id = tt.tag_id WHERE tt.transaction_id = t.id AND lower(tg.name) = lower(?{idx}))"
            ));
        }
    }

    if let Some(ref q) = filters.q {
        let term = q.trim();
        if !term.is_empty() {
            bind_vals.push(Value::from(format!("%{term}%")));
            let idx = bind_vals.len();
            clauses.push(format!(
                "(t.title LIKE ?{idx} OR COALESCE(t.merchant,'') LIKE ?{idx} OR COALESCE(t.description,'') LIKE ?{idx} OR COALESCE(t.notes,'') LIKE ?{idx})"
            ));
        }
    }

    if let Some(ref cursor_str) = filters.cursor {
        if !cursor_str.trim().is_empty() {
            let (c_occ, c_created, c_id) = parse_cursor(cursor_str.trim())?;
            bind_vals.push(Value::from(c_occ));
            let i1 = bind_vals.len();
            bind_vals.push(Value::from(c_created));
            let i2 = bind_vals.len();
            bind_vals.push(Value::from(c_id));
            let i3 = bind_vals.len();
            clauses.push(format!(
                "(t.occurred_on < ?{i1} OR (t.occurred_on = ?{i1} AND (t.created_at < ?{i2} OR (t.created_at = ?{i2} AND t.id < ?{i3}))))"
            ));
        }
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };

    bind_vals.push(Value::from(fetch_limit));
    let limit_idx = bind_vals.len();

    let sql = format!(
        "SELECT
            t.id, t.account_id, a.name, t.currency_code, cur.minor_unit,
            t.transaction_type, t.status, t.amount_minor, t.occurred_on,
            t.title, t.description, t.notes, t.merchant,
            t.category_id, c.name, t.necessity, t.is_split,
            t.version, t.current_journal_entry_id, t.is_archived, t.archived_at,
            t.created_at, t.updated_at
         FROM txn_transaction t
         JOIN account a ON a.id = t.account_id
         JOIN ref_currency cur ON cur.code = t.currency_code
         LEFT JOIN category c ON c.id = t.category_id
         {where_sql}
         ORDER BY t.occurred_on DESC, t.created_at DESC, t.id DESC
         LIMIT ?{limit_idx};"
    );

    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt
        .query_map(rusqlite::params_from_iter(bind_vals), |r| {
            let minor_unit = u8::try_from(r.get::<_, i64>(4)?).unwrap_or(2);
            let amount_minor: i64 = r.get(7)?;
            Ok(TransactionRecord {
                id: r.get(0)?,
                account_id: r.get(1)?,
                account_name: r.get(2)?,
                currency: r.get(3)?,
                minor_unit,
                transaction_type: r.get(5)?,
                status: r.get(6)?,
                amount_minor,
                amount: format_money(amount_minor, minor_unit),
                occurred_on: r.get(8)?,
                title: r.get(9)?,
                description: r.get(10)?,
                notes: r.get(11)?,
                merchant: r.get(12)?,
                category_id: r.get(13)?,
                category_name: r.get(14)?,
                necessity: r.get(15)?,
                is_split: r.get::<_, i64>(16)? != 0,
                splits: Vec::new(),
                tags: Vec::new(),
                version: r.get(17)?,
                current_journal_entry_id: r.get(18)?,
                is_archived: r.get::<_, i64>(19)? != 0,
                archived_at: r.get(20)?,
                created_at: r.get(21)?,
                updated_at: r.get(22)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let has_more = rows.len() > limit;
    if has_more {
        rows.truncate(limit);
    }

    hydrate_splits_and_tags(conn, &mut rows)?;

    let next_cursor = if has_more {
        rows.last()
            .map(|last| format!("{}|{}|{}", last.occurred_on, last.created_at, last.id))
    } else {
        None
    };

    Ok(PaginatedTransactions {
        results: rows,
        next_cursor,
        has_more,
    })
}

pub fn get_transaction(conn: &Connection, transaction_id: &str) -> AppResult<TransactionRecord> {
    let mut tx = conn
        .query_row(
            "SELECT
                t.id, t.account_id, a.name, t.currency_code, cur.minor_unit,
                t.transaction_type, t.status, t.amount_minor, t.occurred_on,
                t.title, t.description, t.notes, t.merchant,
                t.category_id, c.name, t.necessity, t.is_split,
                t.version, t.current_journal_entry_id, t.is_archived, t.archived_at,
                t.created_at, t.updated_at
             FROM txn_transaction t
             JOIN account a ON a.id = t.account_id
             JOIN ref_currency cur ON cur.code = t.currency_code
             LEFT JOIN category c ON c.id = t.category_id
             WHERE t.id = ?1;",
            params![transaction_id],
            |r| {
                let minor_unit = u8::try_from(r.get::<_, i64>(4)?).unwrap_or(2);
                let amount_minor: i64 = r.get(7)?;
                Ok(TransactionRecord {
                    id: r.get(0)?,
                    account_id: r.get(1)?,
                    account_name: r.get(2)?,
                    currency: r.get(3)?,
                    minor_unit,
                    transaction_type: r.get(5)?,
                    status: r.get(6)?,
                    amount_minor,
                    amount: format_money(amount_minor, minor_unit),
                    occurred_on: r.get(8)?,
                    title: r.get(9)?,
                    description: r.get(10)?,
                    notes: r.get(11)?,
                    merchant: r.get(12)?,
                    category_id: r.get(13)?,
                    category_name: r.get(14)?,
                    necessity: r.get(15)?,
                    is_split: r.get::<_, i64>(16)? != 0,
                    splits: Vec::new(),
                    tags: Vec::new(),
                    version: r.get(17)?,
                    current_journal_entry_id: r.get(18)?,
                    is_archived: r.get::<_, i64>(19)? != 0,
                    archived_at: r.get(20)?,
                    created_at: r.get(21)?,
                    updated_at: r.get(22)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Transaction {transaction_id} not found")))?;

    let slice = std::slice::from_mut(&mut tx);
    hydrate_splits_and_tags(conn, slice)?;
    Ok(tx)
}

pub fn get_transaction_audit(
    conn: &Connection,
    transaction_id: &str,
) -> AppResult<Vec<TransactionAuditRecord>> {
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM txn_transaction WHERE id = ?1);",
        params![transaction_id],
        |r| r.get(0),
    )?;
    if !exists {
        return Err(AppError::NotFound(format!(
            "Transaction {transaction_id} not found"
        )));
    }

    let mut stmt = conn.prepare(
        "SELECT id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at
         FROM txn_transaction_audit
         WHERE transaction_id = ?1
         ORDER BY revision ASC;",
    )?;
    let rows = stmt
        .query_map(params![transaction_id], |r| {
            let changed_str: String = r.get(4)?;
            let before_str: String = r.get(5)?;
            let after_str: String = r.get(6)?;
            Ok(TransactionAuditRecord {
                id: r.get(0)?,
                transaction_id: r.get(1)?,
                revision: r.get(2)?,
                reason: r.get(3)?,
                changed_fields: serde_json::from_str(&changed_str).unwrap_or_default(),
                before: serde_json::from_str(&before_str).unwrap_or(serde_json::Value::Null),
                after: serde_json::from_str(&after_str).unwrap_or(serde_json::Value::Null),
                created_at: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn resolve_and_validate_category(
    tx: &SqlTx<'_>,
    category_id: &str,
    expected_kind: &str,
) -> AppResult<String> {
    let row: Option<(String, String, i64)> = tx
        .query_row(
            "SELECT name, kind, is_archived FROM category WHERE id = ?1;",
            params![category_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    let (name, kind, is_archived) =
        row.ok_or_else(|| AppError::NotFound(format!("Category {category_id} not found")))?;
    if is_archived != 0 {
        return Err(AppError::validation(format!(
            "Category '{name}' is archived and cannot be assigned"
        )));
    }
    if kind != expected_kind {
        return Err(AppError::validation(format!(
            "Category '{name}' has kind '{kind}', expected '{expected_kind}'"
        )));
    }
    Ok(name)
}

fn attach_tags_in_tx(tx: &SqlTx<'_>, transaction_id: &str, tags: &[String]) -> AppResult<()> {
    let mut seen = BTreeSet::new();
    let now = Utc::now().to_rfc3339();
    for raw in tags {
        let clean = raw.trim();
        if clean.is_empty() || clean.len() > 40 {
            continue;
        }
        let lower = clean.to_ascii_lowercase();
        if !seen.insert(lower) {
            continue;
        }
        let existing_id: Option<String> = tx
            .query_row(
                "SELECT id FROM tag WHERE lower(name) = lower(?1);",
                params![clean],
                |r| r.get(0),
            )
            .optional()?;
        let tag_id = if let Some(id) = existing_id {
            id
        } else {
            let new_id = uuid::Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO tag (id, name, color, is_system, created_at, updated_at)
                 VALUES (?1, ?2, NULL, 0, ?3, ?3);",
                params![new_id, clean, now],
            )?;
            new_id
        };
        tx.execute(
            "INSERT OR IGNORE INTO txn_transaction_tag (transaction_id, tag_id) VALUES (?1, ?2);",
            params![transaction_id, tag_id],
        )?;
    }
    Ok(())
}

struct PostIncomeExpenseArgs<'a> {
    tx_id: &'a str,
    tx_type: &'a str,
    account_id: &'a str,
    account_nature: &'a str,
    account_name: &'a str,
    currency: &'a str,
    total_minor: i64,
    occurred_on: NaiveDate,
    title: &'a str,
    cat_allocs: &'a [(String, String, i64, String)],
}

fn post_income_or_expense_entry(
    tx: &SqlTx<'_>,
    args: PostIncomeExpenseArgs<'_>,
) -> AppResult<String> {
    let acc_la = get_or_create_account_ledger_account(
        tx,
        args.account_id,
        args.account_nature,
        args.account_name,
        args.currency,
    )?;

    let mut postings = Vec::with_capacity(1 + args.cat_allocs.len());
    if args.tx_type == "expense" {
        postings.push(PostingSpec {
            ledger_account_id: acc_la,
            currency_code: args.currency.to_string(),
            amount_minor: -args.total_minor,
            memo: Some(args.title.to_string()),
        });
        for (cat_id, cat_name, amt, memo) in args.cat_allocs {
            let cat_la = get_or_create_category_ledger_account(
                tx,
                cat_id,
                "expense",
                cat_name,
                args.currency,
            )?;
            postings.push(PostingSpec {
                ledger_account_id: cat_la,
                currency_code: args.currency.to_string(),
                amount_minor: *amt,
                memo: if memo.is_empty() {
                    Some(args.title.to_string())
                } else {
                    Some(memo.clone())
                },
            });
        }
    } else {
        postings.push(PostingSpec {
            ledger_account_id: acc_la,
            currency_code: args.currency.to_string(),
            amount_minor: args.total_minor,
            memo: Some(args.title.to_string()),
        });
        for (cat_id, cat_name, amt, memo) in args.cat_allocs {
            let cat_la = get_or_create_category_ledger_account(
                tx,
                cat_id,
                "income",
                cat_name,
                args.currency,
            )?;
            postings.push(PostingSpec {
                ledger_account_id: cat_la,
                currency_code: args.currency.to_string(),
                amount_minor: -(*amt),
                memo: if memo.is_empty() {
                    Some(args.title.to_string())
                } else {
                    Some(memo.clone())
                },
            });
        }
    }

    let je = post_entry(
        tx,
        EntrySpec {
            entry_type: args.tx_type.to_string(),
            status: "posted".to_string(),
            effective_date: args.occurred_on,
            source_type: "transaction".to_string(),
            source_id: Some(args.tx_id.to_string()),
            description: Some(args.title.to_string()),
            fx_snapshot: serde_json::json!({}),
            reverses_entry_id: None,
            postings,
        },
    )?;

    Ok(je.id)
}

pub fn create_transaction(
    conn: &mut Connection,
    input: CreateTransactionInput,
) -> AppResult<TransactionRecord> {
    let tx = conn.transaction()?;
    let tx_id = create_transaction_in_tx(&tx, input)?;
    tx.commit()?;
    get_transaction(conn, &tx_id)
}

/// Insert and post an income/expense transaction inside an caller-managed SQL transaction.
/// Reused by atomic batch importers so 1,000+ rows commit in one transaction.
pub(crate) fn create_transaction_in_tx(
    tx: &SqlTx<'_>,
    input: CreateTransactionInput,
) -> AppResult<String> {
    if !matches!(input.transaction_type.as_str(), "income" | "expense") {
        return Err(AppError::validation_field(
            "transaction_type",
            "Transaction type must be 'income' or 'expense'",
        ));
    }
    let status = input
        .status
        .clone()
        .unwrap_or_else(|| "completed".to_string());
    validate_status(&status)?;
    validate_necessity(input.necessity.as_deref())?;

    let title = input.title.trim();
    if title.is_empty() {
        return Err(AppError::validation_field(
            "title",
            "Transaction title cannot be empty",
        ));
    }

    let occurred_on = NaiveDate::parse_from_str(input.occurred_on.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("occurred_on", "Expected YYYY-MM-DD date"))?;

    let acc_row: Option<(String, String, String, i64)> = tx
        .query_row(
            "SELECT name, currency_code, nature, is_archived FROM account WHERE id = ?1;",
            params![input.account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()?;
    let (acc_name, acc_currency, acc_nature, acc_archived) = acc_row
        .ok_or_else(|| AppError::NotFound(format!("Account {} not found", input.account_id)))?;
    if acc_archived != 0 {
        return Err(AppError::validation(
            "Cannot record a transaction on an archived account",
        ));
    }

    let currency = input
        .currency
        .as_deref()
        .map(|c| c.trim().to_ascii_uppercase())
        .unwrap_or_else(|| acc_currency.clone());
    if currency != acc_currency {
        return Err(AppError::validation_field(
            "currency",
            format!(
                "Transaction currency {currency} does not match account currency {acc_currency}"
            ),
        ));
    }
    let minor_unit = get_currency_minor_unit(tx, &currency)?;
    let parsed_total = parse_money(&input.amount, &currency, minor_unit)?;
    if parsed_total.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "amount",
            "Transaction amount must be positive",
        ));
    }
    let total_minor = parsed_total.amount_minor;

    let mut cat_allocs: Vec<(String, String, i64, String)> = Vec::new();
    let is_split = input
        .splits
        .as_ref()
        .map(|s| !s.is_empty())
        .unwrap_or(false);
    let single_category_id: Option<String>;

    if is_split {
        let splits = input.splits.as_ref().expect("checked non-empty");
        if splits.len() < 2 {
            return Err(AppError::validation_field(
                "splits",
                "A split transaction must have at least 2 category allocations",
            ));
        }
        single_category_id = None;
        let mut split_sum: i64 = 0;
        for sp in splits {
            let cat_name =
                resolve_and_validate_category(tx, &sp.category_id, &input.transaction_type)?;
            let sp_money = parse_money(&sp.amount, &currency, minor_unit)?;
            if sp_money.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "splits",
                    "Every split amount must be positive",
                ));
            }
            split_sum = checked_add_minor(split_sum, sp_money.amount_minor)?;
            cat_allocs.push((
                sp.category_id.clone(),
                cat_name,
                sp_money.amount_minor,
                sp.memo.clone().unwrap_or_default(),
            ));
        }
        if split_sum != total_minor {
            return Err(AppError::validation_field(
                "splits",
                format!(
                    "Splits total ({split_sum}) does not equal transaction amount ({total_minor})"
                ),
            ));
        }
    } else {
        let cat_id = input.category_id.as_deref().ok_or_else(|| {
            AppError::validation_field("category_id", "Transaction requires a category")
        })?;
        let cat_name = resolve_and_validate_category(tx, cat_id, &input.transaction_type)?;
        single_category_id = Some(cat_id.to_string());
        cat_allocs.push((cat_id.to_string(), cat_name, total_minor, String::new()));
    }

    let tx_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let occurred_str = occurred_on.format("%Y-%m-%d").to_string();

    let je_id = if status == "completed" {
        Some(post_income_or_expense_entry(
            tx,
            PostIncomeExpenseArgs {
                tx_id: &tx_id,
                tx_type: &input.transaction_type,
                account_id: &input.account_id,
                account_nature: &acc_nature,
                account_name: &acc_name,
                currency: &currency,
                total_minor,
                occurred_on,
                title,
                cat_allocs: &cat_allocs,
            },
        )?)
    } else {
        None
    };

    tx.execute(
        "INSERT INTO txn_transaction (
            id, account_id, currency_code, transaction_type, status, amount_minor,
            occurred_on, title, description, notes, merchant, category_id, necessity,
            is_split, version, current_journal_entry_id, counterparty_transaction_id,
            is_archived, archived_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 1, ?15, NULL, 0, NULL, ?16, ?16);",
        params![
            tx_id,
            input.account_id,
            currency,
            input.transaction_type,
            status,
            total_minor,
            occurred_str,
            title,
            input.description,
            input.notes,
            input.merchant,
            single_category_id,
            input.necessity,
            i64::from(is_split),
            je_id,
            now,
        ],
    )?;

    if is_split {
        for (cat_id, _, amt, memo) in &cat_allocs {
            tx.execute(
                "INSERT INTO txn_transaction_split (id, transaction_id, category_id, amount_minor, memo, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6);",
                params![
                    uuid::Uuid::new_v4().to_string(),
                    tx_id,
                    cat_id,
                    amt,
                    if memo.is_empty() { None } else { Some(memo.clone()) },
                    now,
                ],
            )?;
        }
    }

    if let Some(ref tags) = input.tags {
        attach_tags_in_tx(tx, &tx_id, tags)?;
    }

    let after_json = serde_json::json!({
        "transaction_type": input.transaction_type,
        "status": status,
        "amount_minor": total_minor,
        "currency": currency,
        "occurred_on": occurred_str,
        "title": title,
        "is_split": is_split,
        "category_id": single_category_id,
    });
    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, 1, 'Initial creation', '[]', '{}', ?3, ?4);",
        params![
            uuid::Uuid::new_v4().to_string(),
            tx_id,
            after_json.to_string(),
            now,
        ],
    )?;

    Ok(tx_id)
}

/// Update an existing income/expense transaction with optimistic locking and immutable audit trail.
/// Fixes 0.1.0 Defect #11: blocks archived/non-income-expense edits, supports tag & status updates.
pub fn update_transaction(
    conn: &mut Connection,
    transaction_id: &str,
    input: UpdateTransactionInput,
) -> AppResult<TransactionRecord> {
    let reason = input.reason.trim();
    if reason.is_empty() {
        return Err(AppError::validation_field(
            "reason",
            "Edit reason is required for financial audit trail",
        ));
    }

    let existing = get_transaction(conn, transaction_id)?;
    if existing.is_archived {
        return Err(AppError::Conflict(
            "Archived transactions must be restored before editing".to_string(),
        ));
    }
    if !matches!(existing.transaction_type.as_str(), "income" | "expense") {
        return Err(AppError::Conflict(format!(
            "Transactions of type '{}' cannot be modified via generic edit",
            existing.transaction_type
        )));
    }
    if existing.version != input.expected_version {
        return Err(AppError::Conflict(format!(
            "Version conflict: expected {}, current {}",
            input.expected_version, existing.version
        )));
    }

    let new_status = input
        .status
        .clone()
        .unwrap_or_else(|| existing.status.clone());
    validate_status(&new_status)?;

    let new_necessity = match &input.necessity {
        Some(n) => {
            if n.trim().is_empty() {
                None
            } else {
                validate_necessity(Some(n.as_str()))?;
                Some(n.clone())
            }
        }
        None => existing.necessity.clone(),
    };

    let new_title = input
        .title
        .as_deref()
        .map(str::trim)
        .unwrap_or(&existing.title)
        .to_string();
    if new_title.is_empty() {
        return Err(AppError::validation_field(
            "title",
            "Transaction title cannot be empty",
        ));
    }

    let new_occurred_str = input
        .occurred_on
        .as_deref()
        .map(str::trim)
        .unwrap_or(&existing.occurred_on)
        .to_string();
    let new_occurred_on = NaiveDate::parse_from_str(&new_occurred_str, "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("occurred_on", "Expected YYYY-MM-DD date"))?;

    let new_total_minor = if let Some(ref amt_str) = input.amount {
        let m = parse_money(amt_str, &existing.currency, existing.minor_unit)?;
        if m.amount_minor <= 0 {
            return Err(AppError::validation_field(
                "amount",
                "Transaction amount must be positive",
            ));
        }
        m.amount_minor
    } else {
        existing.amount_minor
    };

    let tx = conn.transaction()?;

    // Determine category / splits allocations.
    let mut cat_allocs: Vec<(String, String, i64, String)> = Vec::new();
    let new_is_split: bool;
    let new_category_id: Option<String>;

    if let Some(ref splits_in) = input.splits {
        if splits_in.is_empty() {
            // Switching back to single category requires category_id.
            let cat_id = input
                .category_id
                .as_deref()
                .or(existing.category_id.as_deref())
                .ok_or_else(|| {
                    AppError::validation_field(
                        "category_id",
                        "Clearing splits requires a category_id",
                    )
                })?;
            let cat_name = resolve_and_validate_category(&tx, cat_id, &existing.transaction_type)?;
            new_is_split = false;
            new_category_id = Some(cat_id.to_string());
            cat_allocs.push((cat_id.to_string(), cat_name, new_total_minor, String::new()));
        } else {
            if splits_in.len() < 2 {
                return Err(AppError::validation_field(
                    "splits",
                    "Split transaction requires at least 2 allocations",
                ));
            }
            new_is_split = true;
            new_category_id = None;
            let mut sum: i64 = 0;
            for sp in splits_in {
                let cat_name = resolve_and_validate_category(
                    &tx,
                    &sp.category_id,
                    &existing.transaction_type,
                )?;
                let m = parse_money(&sp.amount, &existing.currency, existing.minor_unit)?;
                if m.amount_minor <= 0 {
                    return Err(AppError::validation_field(
                        "splits",
                        "Split amount must be positive",
                    ));
                }
                sum = checked_add_minor(sum, m.amount_minor)?;
                cat_allocs.push((
                    sp.category_id.clone(),
                    cat_name,
                    m.amount_minor,
                    sp.memo.clone().unwrap_or_default(),
                ));
            }
            if sum != new_total_minor {
                return Err(AppError::validation_field(
                    "splits",
                    format!("Splits total ({sum}) does not equal amount ({new_total_minor})"),
                ));
            }
        }
    } else if let Some(ref cat_id) = input.category_id {
        let cat_name = resolve_and_validate_category(&tx, cat_id, &existing.transaction_type)?;
        new_is_split = false;
        new_category_id = Some(cat_id.clone());
        cat_allocs.push((cat_id.clone(), cat_name, new_total_minor, String::new()));
    } else if existing.is_split {
        new_is_split = true;
        new_category_id = None;
        let split_sum: i64 = existing.splits.iter().map(|s| s.amount_minor).sum();
        if split_sum != new_total_minor {
            return Err(AppError::validation_field(
                "splits",
                "Changing total amount on a split transaction requires supplying updated splits",
            ));
        }
        for sp in &existing.splits {
            cat_allocs.push((
                sp.category_id.clone(),
                sp.category_name.clone(),
                sp.amount_minor,
                sp.memo.clone().unwrap_or_default(),
            ));
        }
    } else {
        let cat_id = existing.category_id.as_deref().ok_or_else(|| {
            AppError::Database("Existing non-split transaction is missing category_id".into())
        })?;
        let cat_name = existing.category_name.clone().unwrap_or_default();
        new_is_split = false;
        new_category_id = Some(cat_id.to_string());
        cat_allocs.push((cat_id.to_string(), cat_name, new_total_minor, String::new()));
    }

    let financial_changed = new_total_minor != existing.amount_minor
        || new_occurred_str != existing.occurred_on
        || new_is_split != existing.is_split
        || new_category_id != existing.category_id
        || input.splits.is_some()
        || new_status != existing.status
        || new_title != existing.title;

    let mut next_je_id = existing.current_journal_entry_id.clone();

    if financial_changed {
        if let Some(ref old_je_id) = existing.current_journal_entry_id {
            reverse_entry(&tx, old_je_id, reason)?;
            next_je_id = None;
        }
        if new_status == "completed" {
            let acc_nature: String = tx.query_row(
                "SELECT nature FROM account WHERE id = ?1;",
                params![existing.account_id],
                |r| r.get(0),
            )?;
            next_je_id = Some(post_income_or_expense_entry(
                &tx,
                PostIncomeExpenseArgs {
                    tx_id: transaction_id,
                    tx_type: &existing.transaction_type,
                    account_id: &existing.account_id,
                    account_nature: &acc_nature,
                    account_name: &existing.account_name,
                    currency: &existing.currency,
                    total_minor: new_total_minor,
                    occurred_on: new_occurred_on,
                    title: &new_title,
                    cat_allocs: &cat_allocs,
                },
            )?);
        }
    }

    let now = Utc::now().to_rfc3339();
    let new_desc = input.description.or(existing.description.clone());
    let new_notes = input.notes.or(existing.notes.clone());
    let new_merchant = input.merchant.or(existing.merchant.clone());

    tx.execute(
        "UPDATE txn_transaction
         SET status = ?1, amount_minor = ?2, occurred_on = ?3, title = ?4,
             description = ?5, notes = ?6, merchant = ?7, category_id = ?8,
             necessity = ?9, is_split = ?10, version = version + 1,
             current_journal_entry_id = ?11, updated_at = ?12
         WHERE id = ?13;",
        params![
            new_status,
            new_total_minor,
            new_occurred_str,
            new_title,
            new_desc,
            new_notes,
            new_merchant,
            new_category_id,
            new_necessity,
            i64::from(new_is_split),
            next_je_id,
            now,
            transaction_id,
        ],
    )?;

    if input.splits.is_some() || input.category_id.is_some() {
        tx.execute(
            "DELETE FROM txn_transaction_split WHERE transaction_id = ?1;",
            params![transaction_id],
        )?;
        if new_is_split {
            for (cat_id, _, amt, memo) in &cat_allocs {
                tx.execute(
                    "INSERT INTO txn_transaction_split (id, transaction_id, category_id, amount_minor, memo, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6);",
                    params![
                        uuid::Uuid::new_v4().to_string(),
                        transaction_id,
                        cat_id,
                        amt,
                        if memo.is_empty() { None } else { Some(memo.clone()) },
                        now,
                    ],
                )?;
            }
        }
    }

    if let Some(ref tags) = input.tags {
        tx.execute(
            "DELETE FROM txn_transaction_tag WHERE transaction_id = ?1;",
            params![transaction_id],
        )?;
        attach_tags_in_tx(&tx, transaction_id, tags)?;
    }

    let mut changed_fields = Vec::new();
    if new_total_minor != existing.amount_minor {
        changed_fields.push("amount");
    }
    if new_occurred_str != existing.occurred_on {
        changed_fields.push("occurred_on");
    }
    if new_title != existing.title {
        changed_fields.push("title");
    }
    if new_status != existing.status {
        changed_fields.push("status");
    }
    if new_category_id != existing.category_id || input.splits.is_some() {
        changed_fields.push("category");
    }
    if input.tags.is_some() {
        changed_fields.push("tags");
    }
    if new_necessity != existing.necessity {
        changed_fields.push("necessity");
    }

    let next_rev: i64 = tx.query_row(
        "SELECT COALESCE(MAX(revision), 0) + 1 FROM txn_transaction_audit WHERE transaction_id = ?1;",
        params![transaction_id],
        |r| r.get(0),
    )?;
    let before_json = serde_json::json!({
        "amount_minor": existing.amount_minor,
        "status": existing.status,
        "occurred_on": existing.occurred_on,
        "title": existing.title,
        "category_id": existing.category_id,
        "is_split": existing.is_split,
        "tags": existing.tags,
    });
    let after_json = serde_json::json!({
        "amount_minor": new_total_minor,
        "status": new_status,
        "occurred_on": new_occurred_str,
        "title": new_title,
        "category_id": new_category_id,
        "is_split": new_is_split,
        "tags": input.tags.unwrap_or(existing.tags),
    });

    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8);",
        params![
            uuid::Uuid::new_v4().to_string(),
            transaction_id,
            next_rev,
            reason,
            serde_json::to_string(&changed_fields).unwrap_or_else(|_| "[]".into()),
            before_json.to_string(),
            after_json.to_string(),
            now,
        ],
    )?;

    tx.commit()?;
    get_transaction(conn, transaction_id)
}

pub fn archive_transaction(
    conn: &mut Connection,
    transaction_id: &str,
    reason: &str,
) -> AppResult<TransactionRecord> {
    let clean_reason = if reason.trim().is_empty() {
        "Archived by user"
    } else {
        reason.trim()
    };
    let existing = get_transaction(conn, transaction_id)?;
    if existing.is_archived {
        return Ok(existing);
    }

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    if let Some(ref je_id) = existing.current_journal_entry_id {
        reverse_entry(&tx, je_id, clean_reason)?;
    }

    tx.execute(
        "UPDATE txn_transaction
         SET is_archived = 1, archived_at = ?1, current_journal_entry_id = NULL,
             version = version + 1, updated_at = ?1
         WHERE id = ?2;",
        params![now, transaction_id],
    )?;

    let next_rev: i64 = tx.query_row(
        "SELECT COALESCE(MAX(revision), 0) + 1 FROM txn_transaction_audit WHERE transaction_id = ?1;",
        params![transaction_id],
        |r| r.get(0),
    )?;
    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, ?3, ?4, '[\"is_archived\"]', '{\"is_archived\":false}', '{\"is_archived\":true}', ?5);",
        params![
            uuid::Uuid::new_v4().to_string(),
            transaction_id,
            next_rev,
            clean_reason,
            now,
        ],
    )?;

    tx.commit()?;
    get_transaction(conn, transaction_id)
}

pub fn restore_transaction(
    conn: &mut Connection,
    transaction_id: &str,
    reason: Option<&str>,
) -> AppResult<TransactionRecord> {
    let clean_reason = reason
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Restored by user");
    let existing = get_transaction(conn, transaction_id)?;
    if !existing.is_archived {
        return Ok(existing);
    }
    if !matches!(existing.transaction_type.as_str(), "income" | "expense") {
        return Err(AppError::Conflict(format!(
            "Restoring '{}' transactions directly is unsupported; recreate the operation cleanly",
            existing.transaction_type
        )));
    }

    let occurred_on = NaiveDate::parse_from_str(&existing.occurred_on, "%Y-%m-%d")
        .map_err(|e| AppError::Database(format!("Invalid occurred_on: {e}")))?;

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    let je_id = if existing.status == "completed" {
        let acc_nature: String = tx.query_row(
            "SELECT nature FROM account WHERE id = ?1;",
            params![existing.account_id],
            |r| r.get(0),
        )?;
        let cat_allocs = if existing.is_split {
            existing
                .splits
                .iter()
                .map(|s| {
                    (
                        s.category_id.clone(),
                        s.category_name.clone(),
                        s.amount_minor,
                        s.memo.clone().unwrap_or_default(),
                    )
                })
                .collect::<Vec<_>>()
        } else {
            let cid = existing
                .category_id
                .clone()
                .ok_or_else(|| AppError::Database("Missing category_id".into()))?;
            let cname = existing.category_name.clone().unwrap_or_default();
            vec![(cid, cname, existing.amount_minor, String::new())]
        };

        Some(post_income_or_expense_entry(
            &tx,
            PostIncomeExpenseArgs {
                tx_id: transaction_id,
                tx_type: &existing.transaction_type,
                account_id: &existing.account_id,
                account_nature: &acc_nature,
                account_name: &existing.account_name,
                currency: &existing.currency,
                total_minor: existing.amount_minor,
                occurred_on,
                title: &existing.title,
                cat_allocs: &cat_allocs,
            },
        )?)
    } else {
        None
    };

    tx.execute(
        "UPDATE txn_transaction
         SET is_archived = 0, archived_at = NULL, current_journal_entry_id = ?1,
             version = version + 1, updated_at = ?2
         WHERE id = ?3;",
        params![je_id, now, transaction_id],
    )?;

    let next_rev: i64 = tx.query_row(
        "SELECT COALESCE(MAX(revision), 0) + 1 FROM txn_transaction_audit WHERE transaction_id = ?1;",
        params![transaction_id],
        |r| r.get(0),
    )?;
    tx.execute(
        "INSERT INTO txn_transaction_audit (id, transaction_id, revision, reason, changed_fields, before_json, after_json, created_at)
         VALUES (?1, ?2, ?3, ?4, '[\"is_archived\"]', '{\"is_archived\":true}', '{\"is_archived\":false}', ?5);",
        params![
            uuid::Uuid::new_v4().to_string(),
            transaction_id,
            next_rev,
            clean_reason,
            now,
        ],
    )?;

    tx.commit()?;
    get_transaction(conn, transaction_id)
}
