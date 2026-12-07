use std::collections::{BTreeSet, HashMap};

use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::domain::currency::{get_currency_minor_unit, get_exchange_rate};
use crate::domain::money::{checked_add_minor, convert_money, format_money};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagRecord {
    pub id: String,
    pub name: String,
    pub color: Option<String>,
    pub is_system: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTagInput {
    pub name: String,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTagInput {
    pub name: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TagBreakdownItem {
    pub tag_id: String,
    pub tag_name: String,
    pub color: Option<String>,
    pub total_minor: i64,
    pub total: String,
    pub transaction_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct NecessityBreakdownItem {
    pub necessity: String,
    pub total_minor: i64,
    pub total: String,
    pub transaction_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TagAnalyticsResponse {
    pub currency: String,
    pub total_expense_minor: i64,
    pub total_expense: String,
    pub by_tag: Vec<TagBreakdownItem>,
    pub by_necessity: Vec<NecessityBreakdownItem>,
    pub conversion_unavailable: bool,
    pub unconverted_currencies: Vec<String>,
}

pub fn list_tags(conn: &Connection) -> AppResult<Vec<TagRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, color, is_system, created_at, updated_at FROM tag ORDER BY name ASC;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(TagRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                is_system: r.get::<_, i64>(3)? != 0,
                created_at: r.get(4)?,
                updated_at: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_tag(conn: &Connection, tag_id: &str) -> AppResult<TagRecord> {
    conn.query_row(
        "SELECT id, name, color, is_system, created_at, updated_at FROM tag WHERE id = ?1;",
        params![tag_id],
        |r| {
            Ok(TagRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                is_system: r.get::<_, i64>(3)? != 0,
                created_at: r.get(4)?,
                updated_at: r.get(5)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Tag {tag_id} not found")))
}

pub fn create_tag(conn: &mut Connection, input: CreateTagInput) -> AppResult<TagRecord> {
    let name = input.name.trim();
    if name.is_empty() || name.len() > 40 {
        return Err(AppError::validation_field(
            "name",
            "Tag name must be 1..=40 non-blank characters",
        ));
    }

    let dup: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM tag WHERE lower(name) = lower(?1));",
        params![name],
        |r| r.get(0),
    )?;
    if dup {
        return Err(AppError::Conflict(format!("Tag '{name}' already exists")));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO tag (id, name, color, is_system, created_at, updated_at)
         VALUES (?1, ?2, ?3, 0, ?4, ?4);",
        params![id, name, input.color, now],
    )?;
    get_tag(conn, &id)
}

pub fn update_tag(
    conn: &mut Connection,
    tag_id: &str,
    input: UpdateTagInput,
) -> AppResult<TagRecord> {
    let existing = get_tag(conn, tag_id)?;
    let new_name = input
        .name
        .as_deref()
        .map(str::trim)
        .unwrap_or(&existing.name)
        .to_string();
    if new_name.is_empty() || new_name.len() > 40 {
        return Err(AppError::validation_field(
            "name",
            "Tag name must be 1..=40 non-blank characters",
        ));
    }

    if !new_name.eq_ignore_ascii_case(&existing.name) {
        let dup: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM tag WHERE lower(name) = lower(?1) AND id <> ?2);",
            params![new_name, tag_id],
            |r| r.get(0),
        )?;
        if dup {
            return Err(AppError::Conflict(format!(
                "Tag '{new_name}' already exists"
            )));
        }
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE tag SET name = ?1, color = ?2, updated_at = ?3 WHERE id = ?4;",
        params![new_name, input.color.or(existing.color), now, tag_id],
    )?;
    get_tag(conn, tag_id)
}

pub fn delete_tag(conn: &mut Connection, tag_id: &str) -> AppResult<()> {
    let _ = get_tag(conn, tag_id)?;
    let in_use: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM txn_transaction_tag WHERE tag_id = ?1);",
        params![tag_id],
        |r| r.get(0),
    )?;
    if in_use {
        return Err(AppError::Conflict(
            "Cannot delete tag while transactions still reference it".to_string(),
        ));
    }
    conn.execute("DELETE FROM tag WHERE id = ?1;", params![tag_id])?;
    Ok(())
}

/// Tag & Necessity spending analytics.
/// Fixes 0.1.0 Defect #4: defaults to `workspace.reporting_currency_code`, converts foreign
/// currencies explicitly via `ExchangeRate`, and isolates unconverted currencies cleanly.
pub fn get_tag_analytics(
    conn: &Connection,
    from: Option<NaiveDate>,
    to: Option<NaiveDate>,
    currency_override: Option<&str>,
) -> AppResult<TagAnalyticsResponse> {
    let target_currency = match currency_override {
        Some(c) => c.trim().to_ascii_uppercase(),
        None => conn
            .query_row(
                "SELECT reporting_currency_code FROM workspace LIMIT 1;",
                [],
                |r| r.get::<_, String>(0),
            )
            .optional()?
            .unwrap_or_else(|| "USD".to_string()),
    };
    let target_minor_unit = get_currency_minor_unit(conn, &target_currency)?;

    let from_str = from.map(|d| d.format("%Y-%m-%d").to_string());
    let to_str = to.map(|d| d.format("%Y-%m-%d").to_string());

    let mut stmt = conn.prepare(
        "SELECT t.id, t.currency_code, c.minor_unit, t.amount_minor, t.occurred_on, t.necessity
         FROM txn_transaction t
         JOIN ref_currency c ON c.code = t.currency_code
         WHERE t.transaction_type = 'expense'
           AND t.status = 'completed'
           AND t.is_archived = 0
           AND (?1 IS NULL OR t.occurred_on >= ?1)
           AND (?2 IS NULL OR t.occurred_on <= ?2);",
    )?;

    let txs = stmt
        .query_map(params![from_str, to_str], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                u8::try_from(r.get::<_, i64>(2)?).unwrap_or(2),
                r.get::<_, i64>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, Option<String>>(5)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // Batch-load all tags for matching transactions to avoid N+1 queries.
    let mut tx_tags_stmt = conn.prepare(
        "SELECT tt.transaction_id, tg.id, tg.name, tg.color
         FROM txn_transaction_tag tt
         JOIN tag tg ON tg.id = tt.tag_id
         JOIN txn_transaction t ON t.id = tt.transaction_id
         WHERE t.transaction_type = 'expense'
           AND t.status = 'completed'
           AND t.is_archived = 0
           AND (?1 IS NULL OR t.occurred_on >= ?1)
           AND (?2 IS NULL OR t.occurred_on <= ?2);",
    )?;
    let mut tags_by_tx: HashMap<String, Vec<(String, String, Option<String>)>> = HashMap::new();
    let tag_rows = tx_tags_stmt.query_map(params![from_str, to_str], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, Option<String>>(3)?,
        ))
    })?;
    for row in tag_rows {
        let (tx_id, tag_id, tag_name, color) = row?;
        tags_by_tx
            .entry(tx_id)
            .or_default()
            .push((tag_id, tag_name, color));
    }

    let mut total_expense_minor: i64 = 0;
    let mut unconverted_currencies = BTreeSet::new();
    let mut tag_totals: HashMap<String, (String, Option<String>, i64, i64)> = HashMap::new();
    let mut necessity_totals: HashMap<String, (i64, i64)> = HashMap::new();

    for (tx_id, tx_curr, tx_minor_unit, amount_minor, occurred_str, necessity_opt) in txs {
        let occurred_on = NaiveDate::parse_from_str(&occurred_str, "%Y-%m-%d").map_err(|e| {
            AppError::Database(format!("Invalid occurred_on '{occurred_str}': {e}"))
        })?;

        let converted_minor = if tx_curr == target_currency {
            amount_minor
        } else if let Some((rate, _)) =
            get_exchange_rate(conn, &tx_curr, &target_currency, occurred_on)?
        {
            convert_money(amount_minor, tx_minor_unit, rate, target_minor_unit)?
        } else {
            unconverted_currencies.insert(tx_curr);
            continue;
        };

        total_expense_minor = checked_add_minor(total_expense_minor, converted_minor)?;

        let nec_key = necessity_opt.unwrap_or_else(|| "unspecified".to_string());
        let nec_entry = necessity_totals.entry(nec_key).or_insert((0, 0));
        nec_entry.0 = checked_add_minor(nec_entry.0, converted_minor)?;
        nec_entry.1 += 1;

        if let Some(tag_list) = tags_by_tx.get(&tx_id) {
            for (tag_id, tag_name, color) in tag_list {
                let t_entry = tag_totals
                    .entry(tag_id.clone())
                    .or_insert_with(|| (tag_name.clone(), color.clone(), 0, 0));
                t_entry.2 = checked_add_minor(t_entry.2, converted_minor)?;
                t_entry.3 += 1;
            }
        }
    }

    let mut by_tag: Vec<TagBreakdownItem> = tag_totals
        .into_iter()
        .map(
            |(tag_id, (tag_name, color, total_minor, transaction_count))| TagBreakdownItem {
                tag_id,
                tag_name,
                color,
                total_minor,
                total: format_money(total_minor, target_minor_unit),
                transaction_count,
            },
        )
        .collect();
    by_tag.sort_by(|a, b| {
        b.total_minor
            .cmp(&a.total_minor)
            .then(a.tag_name.cmp(&b.tag_name))
    });

    let mut by_necessity: Vec<NecessityBreakdownItem> = necessity_totals
        .into_iter()
        .map(
            |(necessity, (total_minor, transaction_count))| NecessityBreakdownItem {
                necessity,
                total_minor,
                total: format_money(total_minor, target_minor_unit),
                transaction_count,
            },
        )
        .collect();
    by_necessity.sort_by_key(|a| std::cmp::Reverse(a.total_minor));

    let conversion_unavailable = !unconverted_currencies.is_empty();

    Ok(TagAnalyticsResponse {
        currency: target_currency,
        total_expense_minor,
        total_expense: format_money(total_expense_minor, target_minor_unit),
        by_tag,
        by_necessity,
        conversion_unavailable,
        unconverted_currencies: unconverted_currencies.into_iter().collect(),
    })
}
