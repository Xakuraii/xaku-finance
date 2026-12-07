use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::domain::ledger::{
    get_or_create_category_ledger_account, post_entry, postings_balance, EntrySpec, PostingSpec,
};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryRecord {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub parent_id: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub is_system: bool,
    pub sort_order: i64,
    pub is_archived: bool,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCategoryInput {
    pub name: String,
    pub kind: String,
    pub parent_id: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCategoryInput {
    pub name: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub sort_order: Option<i64>,
}

pub fn list_categories(
    conn: &Connection,
    include_archived: bool,
    kind: Option<&str>,
) -> AppResult<Vec<CategoryRecord>> {
    if let Some(k) = kind {
        if !matches!(k, "expense" | "income") {
            return Err(AppError::validation_field(
                "kind",
                "Category kind must be 'expense' or 'income'",
            ));
        }
    }

    let mut stmt = conn.prepare(
        "SELECT id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at
         FROM category
         WHERE (?1 = 1 OR is_archived = 0)
           AND (?2 IS NULL OR kind = ?2)
         ORDER BY sort_order ASC, name ASC;",
    )?;
    let rows = stmt
        .query_map(params![i64::from(include_archived), kind], |r| {
            Ok(CategoryRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                parent_id: r.get(3)?,
                icon: r.get(4)?,
                color: r.get(5)?,
                is_system: r.get::<_, i64>(6)? != 0,
                sort_order: r.get(7)?,
                is_archived: r.get::<_, i64>(8)? != 0,
                archived_at: r.get(9)?,
                created_at: r.get(10)?,
                updated_at: r.get(11)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_category(conn: &Connection, category_id: &str) -> AppResult<CategoryRecord> {
    conn.query_row(
        "SELECT id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at
         FROM category WHERE id = ?1;",
        params![category_id],
        |r| {
            Ok(CategoryRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                parent_id: r.get(3)?,
                icon: r.get(4)?,
                color: r.get(5)?,
                is_system: r.get::<_, i64>(6)? != 0,
                sort_order: r.get(7)?,
                is_archived: r.get::<_, i64>(8)? != 0,
                archived_at: r.get(9)?,
                created_at: r.get(10)?,
                updated_at: r.get(11)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Category {category_id} not found")))
}

pub fn create_category(
    conn: &mut Connection,
    input: CreateCategoryInput,
) -> AppResult<CategoryRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Category name cannot be empty",
        ));
    }
    if !matches!(input.kind.as_str(), "expense" | "income") {
        return Err(AppError::validation_field(
            "kind",
            "Category kind must be 'expense' or 'income'",
        ));
    }

    if let Some(ref pid) = input.parent_id {
        let parent = get_category(conn, pid)?;
        if parent.is_archived {
            return Err(AppError::validation(
                "Cannot nest under an archived parent category",
            ));
        }
        if parent.kind != input.kind {
            return Err(AppError::validation(
                "Child category must have the same kind as its parent",
            ));
        }
    }

    let dup: bool = conn.query_row(
        "SELECT EXISTS(
            SELECT 1 FROM category
            WHERE kind = ?1 AND lower(name) = lower(?2) AND COALESCE(parent_id, '') = COALESCE(?3, '')
         );",
        params![input.kind, name, input.parent_id],
        |r| r.get(0),
    )?;
    if dup {
        return Err(AppError::Conflict(format!(
            "Category '{name}' already exists for kind '{}'",
            input.kind
        )));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO category
            (id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, 0, NULL, ?8, ?8);",
        params![
            id,
            name,
            input.kind,
            input.parent_id,
            input.icon,
            input.color,
            input.sort_order.unwrap_or(0),
            now,
        ],
    )?;

    get_category(conn, &id)
}

pub fn update_category(
    conn: &mut Connection,
    category_id: &str,
    input: UpdateCategoryInput,
) -> AppResult<CategoryRecord> {
    let existing = get_category(conn, category_id)?;
    let new_name = input
        .name
        .as_deref()
        .map(str::trim)
        .unwrap_or(&existing.name)
        .to_string();
    if new_name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Category name cannot be empty",
        ));
    }

    if !new_name.eq_ignore_ascii_case(&existing.name) {
        let dup: bool = conn.query_row(
            "SELECT EXISTS(
                SELECT 1 FROM category
                WHERE kind = ?1 AND lower(name) = lower(?2)
                  AND COALESCE(parent_id, '') = COALESCE(?3, '')
                  AND id <> ?4
             );",
            params![existing.kind, new_name, existing.parent_id, category_id],
            |r| r.get(0),
        )?;
        if dup {
            return Err(AppError::Conflict(format!(
                "Category '{new_name}' already exists"
            )));
        }
    }

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE category
         SET name = ?1, icon = ?2, color = ?3, sort_order = ?4, updated_at = ?5
         WHERE id = ?6;",
        params![
            new_name,
            input.icon.or(existing.icon),
            input.color.or(existing.color),
            input.sort_order.unwrap_or(existing.sort_order),
            now,
            category_id,
        ],
    )?;
    get_category(conn, category_id)
}

/// Archive a category, optionally reassigning existing transactions/splits AND moving ledger
/// category postings atomically to `reassign_to_category_id` (fixes 0.1.0 Defect #12).
pub fn archive_category(
    conn: &mut Connection,
    category_id: &str,
    reassign_to_category_id: Option<&str>,
) -> AppResult<CategoryRecord> {
    let existing = get_category(conn, category_id)?;
    if existing.is_archived {
        return Ok(existing);
    }

    let now = Utc::now().to_rfc3339();
    let today = Utc::now().date_naive();
    let tx = conn.transaction()?;

    if let Some(target_id) = reassign_to_category_id {
        if target_id == category_id {
            return Err(AppError::validation("Cannot reassign category to itself"));
        }
        let target_row: Option<(String, String, i64)> = tx
            .query_row(
                "SELECT name, kind, is_archived FROM category WHERE id = ?1;",
                params![target_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        let (target_name, target_kind, target_archived) = target_row
            .ok_or_else(|| AppError::NotFound(format!("Target category {target_id} not found")))?;

        if target_archived != 0 {
            return Err(AppError::validation(
                "Cannot reassign to an archived target category",
            ));
        }
        if target_kind != existing.kind {
            return Err(AppError::validation(
                "Target reassignment category must have the same kind (income/expense)",
            ));
        }

        // Reassign non-split transactions and split rows.
        tx.execute(
            "UPDATE txn_transaction SET category_id = ?1, updated_at = ?2 WHERE category_id = ?3;",
            params![target_id, now, category_id],
        )?;
        tx.execute(
            "UPDATE txn_transaction_split SET category_id = ?1, updated_at = ?2 WHERE category_id = ?3;",
            params![target_id, now, category_id],
        )?;

        // Reassign any ledger balances per currency on category ledger accounts so reports stay reconciled.
        let prefix = format!("{}:{category_id}:%", existing.kind);
        let cat_ledger_accounts: Vec<(String, String)> = {
            let mut stmt =
                tx.prepare("SELECT id, currency_code FROM ledger_account WHERE code LIKE ?1;")?;
            let list = stmt
                .query_map(params![prefix], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;
            list
        };

        for (old_la_id, curr) in cat_ledger_accounts {
            let bal = postings_balance(&tx, &old_la_id, None)?;
            if bal == 0 {
                continue;
            }
            let target_la_id = get_or_create_category_ledger_account(
                &tx,
                target_id,
                &target_kind,
                &target_name,
                &curr,
            )?;
            let neg_bal = bal
                .checked_neg()
                .ok_or_else(|| AppError::validation("Category balance overflow"))?;
            post_entry(
                &tx,
                EntrySpec {
                    entry_type: "adjustment".to_string(),
                    status: "posted".to_string(),
                    effective_date: today,
                    source_type: "category_reassignment".to_string(),
                    source_id: Some(category_id.to_string()),
                    description: Some(format!(
                        "Reassign archived category '{}' -> '{}'",
                        existing.name, target_name
                    )),
                    fx_snapshot: serde_json::json!({}),
                    reverses_entry_id: None,
                    postings: vec![
                        PostingSpec {
                            ledger_account_id: old_la_id,
                            currency_code: curr.clone(),
                            amount_minor: neg_bal,
                            memo: Some("Category archival transfer out".to_string()),
                        },
                        PostingSpec {
                            ledger_account_id: target_la_id,
                            currency_code: curr,
                            amount_minor: bal,
                            memo: Some("Category archival transfer in".to_string()),
                        },
                    ],
                },
            )?;
        }
    }

    tx.execute(
        "UPDATE category SET is_archived = 1, archived_at = ?1, updated_at = ?1 WHERE id = ?2;",
        params![now, category_id],
    )?;
    tx.commit()?;

    get_category(conn, category_id)
}
