use std::collections::HashMap;
use std::str::FromStr;

use chrono::{Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::postings_balance;
use crate::domain::money::{format_money, parse_money};
use crate::domain::settings::{get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavingsAllocationRecord {
    pub id: String,
    pub account_id: String,
    pub account_name: String,
    pub allocated_minor: i64,
    pub allocated_amount: String,
    pub currency_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavingsGoalRecord {
    pub id: String,
    pub name: String,
    pub target_amount: String,
    pub target_amount_minor: i64,
    pub currency: String,
    pub minor_unit: u8,
    pub target_date: Option<String>,
    pub linked_account_id: Option<String>,
    pub linked_account_name: Option<String>,
    pub strategy: String,
    pub status: String,
    pub notes: Option<String>,
    pub is_archived: bool,
    pub achieved_at: Option<String>,
    pub current_amount: String,
    pub current_amount_minor: i64,
    pub progress_percent: f64,
    pub is_overfunded: bool,
    pub overfunded_amount_minor: i64,
    pub unallocated_capacity: i64,
    pub allocations: Vec<SavingsAllocationRecord>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateSavingsGoalInput {
    pub name: String,
    pub target_amount: String,
    pub currency: String,
    pub target_date: Option<String>,
    pub linked_account_id: Option<String>,
    pub strategy: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateSavingsGoalInput {
    pub name: Option<String>,
    pub target_amount: Option<String>,
    pub target_date: Option<Option<String>>,
    pub linked_account_id: Option<Option<String>>,
    pub strategy: Option<String>,
    pub status: Option<String>,
    pub notes: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavingsContributionRecord {
    pub id: String,
    pub goal_id: String,
    pub goal_name: String,
    pub account_id: String,
    pub account_name: String,
    pub transfer_transaction_id: Option<String>,
    pub kind: String,
    pub amount: String,
    pub amount_minor: i64,
    pub currency: String,
    pub occurred_on: String,
    pub note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecordContributionInput {
    pub kind: String,
    pub amount: String,
    pub account_id: String,
    pub transfer_transaction_id: Option<String>,
    pub occurred_on: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoalProjection {
    pub goal_id: String,
    pub currency: String,
    pub target_amount_minor: i64,
    pub current_amount_minor: i64,
    pub remaining_amount_minor: i64,
    pub target_date: Option<String>,
    pub days_remaining: Option<i64>,
    pub months_remaining: Option<i64>,
    pub required_monthly_contribution: Option<String>,
    pub projected_completion_date: Option<String>,
}

struct RawGoal {
    id: String,
    name: String,
    target_amount_minor: i64,
    currency: String,
    target_date: Option<String>,
    linked_account_id: Option<String>,
    linked_account_name: Option<String>,
    strategy: String,
    status: String,
    notes: Option<String>,
    is_archived: bool,
    achieved_at: Option<String>,
    created_at: String,
    updated_at: String,
}

fn load_raw_goal(conn: &Connection, goal_id: &str) -> AppResult<RawGoal> {
    conn.query_row(
        "SELECT g.id, g.name, g.target_amount_minor, g.currency_code, g.target_date,
                g.linked_account_id, a.name, g.strategy, g.status, g.notes,
                g.is_archived, g.achieved_at, g.created_at, g.updated_at
         FROM savings_goal g
         LEFT JOIN account a ON a.id = g.linked_account_id
         WHERE g.id = ?1;",
        params![goal_id],
        |r| {
            Ok(RawGoal {
                id: r.get(0)?,
                name: r.get(1)?,
                target_amount_minor: r.get(2)?,
                currency: r.get(3)?,
                target_date: r.get(4)?,
                linked_account_id: r.get(5)?,
                linked_account_name: r.get(6)?,
                strategy: r.get(7)?,
                status: r.get(8)?,
                notes: r.get(9)?,
                is_archived: r.get::<_, i64>(10)? != 0,
                achieved_at: r.get(11)?,
                created_at: r.get(12)?,
                updated_at: r.get(13)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Savings goal '{goal_id}' not found")))
}

/// Compute account's net available balance and unallocated savings capacity:
/// `balance - pending_outflows - sum(allocated_minor across active/achieved/paused goals)`.
pub fn account_unallocated_capacity(conn: &Connection, account_id: &str) -> AppResult<i64> {
    let ledger_acct_id: Option<String> = conn
        .query_row(
            "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
            params![account_id],
            |r| r.get(0),
        )
        .optional()?;

    let balance = match ledger_acct_id {
        Some(la_id) => postings_balance(conn, &la_id, None)?,
        None => 0,
    };

    let pending_outflows: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0)
         FROM txn_transaction
         WHERE account_id = ?1
           AND is_archived = 0
           AND status = 'pending'
           AND transaction_type IN ('expense', 'transfer', 'debt_repayment');",
        params![account_id],
        |r| r.get(0),
    )?;

    let allocated: i64 = conn.query_row(
        "SELECT COALESCE(SUM(sa.allocated_minor), 0)
         FROM savings_allocation sa
         JOIN savings_goal sg ON sg.id = sa.goal_id
         WHERE sa.account_id = ?1
           AND sg.is_archived = 0
           AND sg.status IN ('active', 'achieved', 'paused');",
        params![account_id],
        |r| r.get(0),
    )?;

    Ok(balance
        .saturating_sub(pending_outflows)
        .saturating_sub(allocated))
}

/// Compute unified `current_amount_minor` across both `linked_account` and `earmark` strategies
/// (fixing Defect #14 so dashboard, evaluators, and goal cards share one source of truth).
fn compute_goal_current_amount_minor(conn: &Connection, raw: &RawGoal) -> AppResult<i64> {
    let earmarked_sum: i64 = conn.query_row(
        "SELECT COALESCE(SUM(allocated_minor), 0) FROM savings_allocation WHERE goal_id = ?1;",
        params![raw.id],
        |r| r.get(0),
    )?;

    if raw.strategy == "linked_account" {
        if let Some(ref acct_id) = raw.linked_account_id {
            let ledger_acct_id: Option<String> = conn
                .query_row(
                    "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
                    params![acct_id],
                    |r| r.get(0),
                )
                .optional()?;
            let acct_bal = match ledger_acct_id {
                Some(la_id) => postings_balance(conn, &la_id, None)?.max(0),
                None => 0,
            };
            let other_allocs_on_linked: i64 = conn.query_row(
                "SELECT COALESCE(SUM(sa.allocated_minor), 0)
                 FROM savings_allocation sa
                 JOIN savings_goal sg ON sg.id = sa.goal_id
                 WHERE sa.account_id = ?1
                   AND sa.goal_id <> ?2
                   AND sg.is_archived = 0;",
                params![acct_id, raw.id],
                |r| r.get(0),
            )?;
            let linked_net = acct_bal.saturating_sub(other_allocs_on_linked).max(0);
            let non_linked_earmarks: i64 = conn.query_row(
                "SELECT COALESCE(SUM(allocated_minor), 0)
                 FROM savings_allocation
                 WHERE goal_id = ?1 AND account_id <> ?2;",
                params![raw.id, acct_id],
                |r| r.get(0),
            )?;
            return Ok(linked_net.saturating_add(non_linked_earmarks));
        }
    }

    Ok(earmarked_sum.max(0))
}

fn assemble_goal(conn: &Connection, raw: RawGoal) -> AppResult<SavingsGoalRecord> {
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;

    let mut alloc_stmt = conn.prepare(
        "SELECT sa.id, sa.account_id, a.name, sa.allocated_minor, sa.currency_code
         FROM savings_allocation sa
         JOIN account a ON a.id = sa.account_id
         WHERE sa.goal_id = ?1 AND sa.allocated_minor > 0
         ORDER BY a.name ASC;",
    )?;
    let allocations = alloc_stmt
        .query_map(params![raw.id], |r| {
            let minor: i64 = r.get(3)?;
            Ok(SavingsAllocationRecord {
                id: r.get(0)?,
                account_id: r.get(1)?,
                account_name: r.get(2)?,
                allocated_minor: minor,
                allocated_amount: format_money(minor, minor_unit),
                currency_code: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(alloc_stmt);

    let current_amount_minor = compute_goal_current_amount_minor(conn, &raw)?;
    let progress_percent = if raw.target_amount_minor > 0 {
        let pct = (Decimal::from(current_amount_minor) * Decimal::from(100)
            / Decimal::from(raw.target_amount_minor))
        .round_dp(2);
        pct.to_string().parse::<f64>().unwrap_or(0.0).min(100.0)
    } else {
        0.0
    };
    let is_overfunded = current_amount_minor > raw.target_amount_minor;
    let overfunded_amount_minor = (current_amount_minor - raw.target_amount_minor).max(0);

    let unallocated_capacity = if let Some(ref acct_id) = raw.linked_account_id {
        account_unallocated_capacity(conn, acct_id)?.max(0)
    } else {
        0
    };

    let effective_status = if !raw.is_archived
        && raw.status == "active"
        && current_amount_minor >= raw.target_amount_minor
    {
        "achieved".to_string()
    } else {
        raw.status.clone()
    };

    Ok(SavingsGoalRecord {
        id: raw.id,
        name: raw.name,
        target_amount: format_money(raw.target_amount_minor, minor_unit),
        target_amount_minor: raw.target_amount_minor,
        currency: raw.currency,
        minor_unit,
        target_date: raw.target_date,
        linked_account_id: raw.linked_account_id,
        linked_account_name: raw.linked_account_name,
        strategy: raw.strategy,
        status: effective_status,
        notes: raw.notes,
        is_archived: raw.is_archived,
        achieved_at: raw.achieved_at,
        current_amount: format_money(current_amount_minor, minor_unit),
        current_amount_minor,
        progress_percent,
        is_overfunded,
        overfunded_amount_minor,
        unallocated_capacity,
        allocations,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
    })
}

pub fn list_savings_goals(
    conn: &Connection,
    include_archived: bool,
) -> AppResult<Vec<SavingsGoalRecord>> {
    let sql = if include_archived {
        "SELECT g.id, g.name, g.target_amount_minor, g.currency_code, g.target_date,
                g.linked_account_id, a.name, g.strategy, g.status, g.notes,
                g.is_archived, g.achieved_at, g.created_at, g.updated_at
         FROM savings_goal g
         LEFT JOIN account a ON a.id = g.linked_account_id
         ORDER BY g.is_archived ASC, COALESCE(g.target_date, '9999-12-31') ASC, g.name ASC;"
    } else {
        "SELECT g.id, g.name, g.target_amount_minor, g.currency_code, g.target_date,
                g.linked_account_id, a.name, g.strategy, g.status, g.notes,
                g.is_archived, g.achieved_at, g.created_at, g.updated_at
         FROM savings_goal g
         LEFT JOIN account a ON a.id = g.linked_account_id
         WHERE g.is_archived = 0
         ORDER BY COALESCE(g.target_date, '9999-12-31') ASC, g.name ASC;"
    };
    let mut stmt = conn.prepare(sql)?;
    let raws = stmt
        .query_map([], |r| {
            Ok(RawGoal {
                id: r.get(0)?,
                name: r.get(1)?,
                target_amount_minor: r.get(2)?,
                currency: r.get(3)?,
                target_date: r.get(4)?,
                linked_account_id: r.get(5)?,
                linked_account_name: r.get(6)?,
                strategy: r.get(7)?,
                status: r.get(8)?,
                notes: r.get(9)?,
                is_archived: r.get::<_, i64>(10)? != 0,
                achieved_at: r.get(11)?,
                created_at: r.get(12)?,
                updated_at: r.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let mut out = Vec::with_capacity(raws.len());
    for r in raws {
        out.push(assemble_goal(conn, r)?);
    }
    Ok(out)
}

pub fn create_savings_goal(
    conn: &mut Connection,
    input: CreateSavingsGoalInput,
) -> AppResult<SavingsGoalRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Savings goal name cannot be empty",
        ));
    }
    let currency = input.currency.trim().to_ascii_uppercase();
    let minor_unit = get_currency_minor_unit(conn, &currency)?;
    let target_money = parse_money(&input.target_amount, &currency, minor_unit)?;
    if target_money.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "target_amount",
            "Target amount must be greater than zero",
        ));
    }

    let strategy = input.strategy.unwrap_or_else(|| {
        if input.linked_account_id.is_some() {
            "linked_account".to_string()
        } else {
            "earmark".to_string()
        }
    });
    if !matches!(strategy.as_str(), "linked_account" | "earmark") {
        return Err(AppError::validation_field(
            "strategy",
            "Strategy must be 'linked_account' or 'earmark'",
        ));
    }
    if strategy == "linked_account" && input.linked_account_id.is_none() {
        return Err(AppError::validation_field(
            "linked_account_id",
            "linked_account strategy requires linked_account_id",
        ));
    }

    if let Some(ref acct_id) = input.linked_account_id {
        let (acct_curr, acct_arch, acct_nature): (String, bool, String) = conn
            .query_row(
                "SELECT currency_code, is_archived, nature FROM account WHERE id = ?1;",
                params![acct_id],
                |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0, r.get(2)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Account '{acct_id}' not found")))?;
        if acct_arch {
            return Err(AppError::validation_field(
                "linked_account_id",
                "Cannot link a savings goal to an archived account",
            ));
        }
        if acct_nature != "asset" {
            return Err(AppError::validation_field(
                "linked_account_id",
                "Savings goals must link to an asset account",
            ));
        }
        if acct_curr != currency {
            return Err(AppError::validation_field(
                "linked_account_id",
                format!(
                    "Linked account currency ({acct_curr}) must match goal currency ({currency})"
                ),
            ));
        }
    }

    let target_date = match input.target_date {
        Some(ref s) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("target_date", "Expected YYYY-MM-DD"))?;
            Some(d.format("%Y-%m-%d").to_string())
        }
        _ => None,
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO savings_goal (
            id, name, target_amount_minor, currency_code, target_date,
            linked_account_id, strategy, status, notes, is_archived,
            achieved_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'active', ?8, 0, NULL, ?9, ?9);",
        params![
            id,
            name,
            target_money.amount_minor,
            currency,
            target_date,
            input.linked_account_id,
            strategy,
            input.notes,
            now
        ],
    )?;

    let raw = load_raw_goal(conn, &id)?;
    assemble_goal(conn, raw)
}

pub fn update_savings_goal(
    conn: &mut Connection,
    goal_id: &str,
    input: UpdateSavingsGoalInput,
) -> AppResult<SavingsGoalRecord> {
    let existing = load_raw_goal(conn, goal_id)?;
    let minor_unit = get_currency_minor_unit(conn, &existing.currency)?;

    let name = match input.name {
        Some(n) => {
            let trimmed = n.trim();
            if trimmed.is_empty() {
                return Err(AppError::validation_field("name", "Name cannot be empty"));
            }
            trimmed.to_string()
        }
        None => existing.name.clone(),
    };

    let target_amount_minor = match input.target_amount {
        Some(t) => {
            let m = parse_money(&t, &existing.currency, minor_unit)?;
            if m.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "target_amount",
                    "Target amount must be positive",
                ));
            }
            m.amount_minor
        }
        None => existing.target_amount_minor,
    };

    let strategy = input.strategy.unwrap_or_else(|| existing.strategy.clone());
    if !matches!(strategy.as_str(), "linked_account" | "earmark") {
        return Err(AppError::validation_field(
            "strategy",
            "Strategy must be 'linked_account' or 'earmark'",
        ));
    }

    let linked_account_id = match input.linked_account_id {
        Some(opt) => opt,
        None => existing.linked_account_id.clone(),
    };
    if strategy == "linked_account" && linked_account_id.is_none() {
        return Err(AppError::validation_field(
            "linked_account_id",
            "linked_account strategy requires linked_account_id",
        ));
    }
    if let Some(ref acct_id) = linked_account_id {
        let acct_curr: String = conn
            .query_row(
                "SELECT currency_code FROM account WHERE id = ?1 AND is_archived = 0;",
                params![acct_id],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound("Linked account not found or archived".into()))?;
        if acct_curr != existing.currency {
            return Err(AppError::validation_field(
                "linked_account_id",
                "Linked account currency must match goal currency",
            ));
        }
    }

    let target_date = match input.target_date {
        Some(Some(s)) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("target_date", "Expected YYYY-MM-DD"))?;
            Some(d.format("%Y-%m-%d").to_string())
        }
        Some(_) => None,
        None => existing.target_date.clone(),
    };

    let status = match input.status {
        Some(s) => {
            if !matches!(s.as_str(), "active" | "achieved" | "paused" | "archived") {
                return Err(AppError::validation_field("status", "Invalid goal status"));
            }
            s
        }
        None => existing.status.clone(),
    };

    let notes = input.notes.unwrap_or(existing.notes.clone());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE savings_goal
         SET name = ?1, target_amount_minor = ?2, target_date = ?3,
             linked_account_id = ?4, strategy = ?5, status = ?6,
             notes = ?7, updated_at = ?8
         WHERE id = ?9;",
        params![
            name,
            target_amount_minor,
            target_date,
            linked_account_id,
            strategy,
            status,
            notes,
            now,
            goal_id
        ],
    )?;

    let raw = load_raw_goal(conn, goal_id)?;
    assemble_goal(conn, raw)
}

pub fn archive_savings_goal(conn: &mut Connection, goal_id: &str) -> AppResult<SavingsGoalRecord> {
    let _ = load_raw_goal(conn, goal_id)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE savings_goal SET is_archived = 1, status = 'archived', updated_at = ?1 WHERE id = ?2;",
        params![now, goal_id],
    )?;
    let raw = load_raw_goal(conn, goal_id)?;
    assemble_goal(conn, raw)
}

pub fn restore_savings_goal(conn: &mut Connection, goal_id: &str) -> AppResult<SavingsGoalRecord> {
    let raw = load_raw_goal(conn, goal_id)?;
    let current = compute_goal_current_amount_minor(conn, &raw)?;
    let next_status = if current >= raw.target_amount_minor {
        "achieved"
    } else {
        "active"
    };
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE savings_goal SET is_archived = 0, status = ?1, updated_at = ?2 WHERE id = ?3;",
        params![next_status, now, goal_id],
    )?;
    let reloaded = load_raw_goal(conn, goal_id)?;
    assemble_goal(conn, reloaded)
}

pub fn list_savings_contributions(
    conn: &Connection,
    goal_id: &str,
) -> AppResult<Vec<SavingsContributionRecord>> {
    let raw = load_raw_goal(conn, goal_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;

    let mut stmt = conn.prepare(
        "SELECT sc.id, sc.goal_id, sg.name, sc.account_id, a.name,
                sc.transfer_transaction_id, sc.kind, sc.amount_minor,
                sc.currency_code, sc.occurred_on, sc.note, sc.created_at
         FROM savings_contribution sc
         JOIN savings_goal sg ON sg.id = sc.goal_id
         JOIN account a ON a.id = sc.account_id
         WHERE sc.goal_id = ?1
         ORDER BY sc.occurred_on DESC, sc.created_at DESC;",
    )?;
    let rows = stmt
        .query_map(params![goal_id], |r| {
            let amt: i64 = r.get(7)?;
            Ok(SavingsContributionRecord {
                id: r.get(0)?,
                goal_id: r.get(1)?,
                goal_name: r.get(2)?,
                account_id: r.get(3)?,
                account_name: r.get(4)?,
                transfer_transaction_id: r.get(5)?,
                kind: r.get(6)?,
                amount: format_money(amt, minor_unit),
                amount_minor: amt,
                currency: r.get(8)?,
                occurred_on: r.get(9)?,
                note: r.get(10)?,
                created_at: r.get(11)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// Record a savings contribution, enforcing pending-outflow & unallocated-capacity checks across
/// `earmark`, `transfer_in`, and positive `adjustment` kinds (fixes Defect #14).
pub fn record_savings_contribution(
    conn: &mut Connection,
    goal_id: &str,
    input: RecordContributionInput,
) -> AppResult<SavingsContributionRecord> {
    let raw = load_raw_goal(conn, goal_id)?;
    if raw.is_archived {
        return Err(AppError::Conflict(
            "Cannot contribute to an archived savings goal".into(),
        ));
    }
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;

    let kind = input.kind.as_str();
    if !matches!(
        kind,
        "transfer_in" | "earmark" | "adjustment" | "withdrawal"
    ) {
        return Err(AppError::validation_field(
            "kind",
            "Invalid contribution kind",
        ));
    }

    let (acct_name, acct_curr, acct_arch, acct_nature): (String, String, bool, String) = conn
        .query_row(
            "SELECT name, currency_code, is_archived, nature FROM account WHERE id = ?1;",
            params![input.account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get::<_, i64>(2)? != 0, r.get(3)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Account '{}' not found", input.account_id)))?;
    if acct_arch {
        return Err(AppError::Conflict(
            "Cannot allocate savings from an archived account".into(),
        ));
    }
    if acct_nature != "asset" {
        return Err(AppError::validation_field(
            "account_id",
            "Savings allocations require an asset account",
        ));
    }
    if acct_curr != raw.currency {
        return Err(AppError::validation_field(
            "account_id",
            format!(
                "Account currency ({acct_curr}) must match goal currency ({})",
                raw.currency
            ),
        ));
    }

    let parsed = parse_money(&input.amount, &raw.currency, minor_unit)?;
    if parsed.amount_minor == 0 {
        return Err(AppError::validation_field(
            "amount",
            "Contribution amount cannot be zero",
        ));
    }

    let signed_minor = match kind {
        "transfer_in" | "earmark" => {
            if parsed.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "amount",
                    format!("{kind} contribution must be positive"),
                ));
            }
            parsed.amount_minor
        }
        "withdrawal" => {
            // Accept positive UI input or negative signed value and normalize to negative minor units.
            -(parsed.amount_minor.abs())
        }
        "adjustment" => parsed.amount_minor,
        _ => unreachable!(),
    };

    if kind == "transfer_in" {
        let tx_id = input.transfer_transaction_id.as_deref().ok_or_else(|| {
            AppError::validation_field(
                "transfer_transaction_id",
                "transfer_in contributions require an existing transfer_transaction_id",
            )
        })?;
        let tx_info: Option<(String, String, bool)> = conn
            .query_row(
                "SELECT transaction_type, currency_code, is_archived FROM txn_transaction WHERE id = ?1;",
                params![tx_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get::<_, i64>(2)? != 0)),
            )
            .optional()?;
        let (ttype, tcurr, tarch) =
            tx_info.ok_or_else(|| AppError::NotFound("Transfer transaction not found".into()))?;
        if tarch || ttype != "transfer" || tcurr != raw.currency {
            return Err(AppError::validation_field(
                "transfer_transaction_id",
                "Referenced transaction must be an active transfer in the goal currency",
            ));
        }
    } else if input.transfer_transaction_id.is_some() {
        return Err(AppError::validation_field(
            "transfer_transaction_id",
            format!("transfer_transaction_id is not allowed for '{kind}' contributions"),
        ));
    }

    let occurred_on = match input.occurred_on {
        Some(ref s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("occurred_on", "Expected YYYY-MM-DD"))?,
        _ => today,
    };

    let current_alloc: i64 = conn
        .query_row(
            "SELECT allocated_minor FROM savings_allocation WHERE goal_id = ?1 AND account_id = ?2;",
            params![goal_id, input.account_id],
            |r| r.get(0),
        )
        .optional()?
        .unwrap_or(0);

    if signed_minor > 0 {
        let free_cap = account_unallocated_capacity(conn, &input.account_id)?;
        if signed_minor > free_cap {
            return Err(AppError::Conflict(format!(
                "Insufficient unallocated capacity in '{acct_name}': available {}, requested {}",
                format_money(free_cap.max(0), minor_unit),
                format_money(signed_minor, minor_unit)
            )));
        }
    } else if raw.strategy == "earmark" && current_alloc.saturating_add(signed_minor) < 0 {
        return Err(AppError::Conflict(format!(
            "Cannot withdraw more than allocated balance ({}) for this account",
            format_money(current_alloc, minor_unit)
        )));
    }

    let new_alloc = current_alloc.saturating_add(signed_minor).max(0);
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let occurred_str = occurred_on.format("%Y-%m-%d").to_string();

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO savings_contribution (
            id, goal_id, account_id, transfer_transaction_id, kind,
            amount_minor, currency_code, occurred_on, note, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
        params![
            id,
            goal_id,
            input.account_id,
            input.transfer_transaction_id,
            kind,
            signed_minor,
            raw.currency,
            occurred_str,
            input.note,
            now
        ],
    )?;

    tx.execute(
        "INSERT INTO savings_allocation (
            id, goal_id, account_id, allocated_minor, currency_code, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
         ON CONFLICT(goal_id, account_id) DO UPDATE SET
            allocated_minor = excluded.allocated_minor,
            updated_at = excluded.updated_at;",
        params![
            uuid::Uuid::new_v4().to_string(),
            goal_id,
            input.account_id,
            new_alloc,
            raw.currency,
            now
        ],
    )?;

    tx.commit()?;

    // Recompute goal achieved status after contribution.
    let updated_raw = load_raw_goal(conn, goal_id)?;
    let new_total = compute_goal_current_amount_minor(conn, &updated_raw)?;
    if new_total >= updated_raw.target_amount_minor && updated_raw.status == "active" {
        let achieved_now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE savings_goal SET status = 'achieved', achieved_at = COALESCE(achieved_at, ?1), updated_at = ?1 WHERE id = ?2;",
            params![achieved_now, goal_id],
        )?;
    }

    Ok(SavingsContributionRecord {
        id,
        goal_id: goal_id.to_string(),
        goal_name: raw.name,
        account_id: input.account_id,
        account_name: acct_name,
        transfer_transaction_id: input.transfer_transaction_id,
        kind: kind.to_string(),
        amount: format_money(signed_minor, minor_unit),
        amount_minor: signed_minor,
        currency: raw.currency,
        occurred_on: occurred_str,
        note: input.note,
        created_at: now,
    })
}

pub fn get_savings_projection(conn: &Connection, goal_id: &str) -> AppResult<GoalProjection> {
    let raw = load_raw_goal(conn, goal_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let current_amount_minor = compute_goal_current_amount_minor(conn, &raw)?;
    let remaining_amount_minor = (raw.target_amount_minor - current_amount_minor).max(0);

    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;

    let (days_remaining, months_remaining, required_monthly_contribution) =
        if let Some(ref td_str) = raw.target_date {
            let td = NaiveDate::parse_from_str(td_str, "%Y-%m-%d")
                .map_err(|e| AppError::Database(format!("Invalid target_date: {e}")))?;
            let days = (td - today).num_days().max(0);
            let months_dec = (Decimal::from(days) / Decimal::from_str("30.4375").unwrap())
                .ceil()
                .max(if days > 0 {
                    Decimal::ONE
                } else {
                    Decimal::ZERO
                });
            let months = months_dec.to_i64().unwrap_or(0);

            let req = if remaining_amount_minor == 0 {
                Some(format_money(0, minor_unit))
            } else if months > 0 {
                let scale = Decimal::from(10_i64.pow(u32::from(minor_unit)));
                let rem_major = Decimal::from(remaining_amount_minor) / scale;
                let monthly_minor = ((rem_major / Decimal::from(months)) * scale)
                    .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero)
                    .to_i64()
                    .unwrap_or(remaining_amount_minor);
                Some(format_money(monthly_minor, minor_unit))
            } else {
                Some(format_money(remaining_amount_minor, minor_unit))
            };
            (Some(days), Some(months), req)
        } else {
            (None, None, None)
        };

    // Estimate projected completion date from trailing 90-day contribution pace.
    let lookback_start = (today - Duration::days(90)).format("%Y-%m-%d").to_string();
    let recent_net: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0)
         FROM savings_contribution
         WHERE goal_id = ?1 AND occurred_on >= ?2;",
        params![goal_id, lookback_start],
        |r| r.get(0),
    )?;

    let projected_completion_date = if remaining_amount_minor == 0 {
        Some(today.format("%Y-%m-%d").to_string())
    } else if recent_net > 0 {
        let daily_rate = Decimal::from(recent_net) / Decimal::from(90);
        let needed_days = (Decimal::from(remaining_amount_minor) / daily_rate)
            .ceil()
            .to_i64()
            .unwrap_or(3650)
            .min(36500);
        Some(
            (today + Duration::days(needed_days))
                .format("%Y-%m-%d")
                .to_string(),
        )
    } else {
        raw.target_date.clone()
    };

    Ok(GoalProjection {
        goal_id: raw.id,
        currency: raw.currency,
        target_amount_minor: raw.target_amount_minor,
        current_amount_minor,
        remaining_amount_minor,
        target_date: raw.target_date,
        days_remaining,
        months_remaining,
        required_monthly_contribution,
        projected_completion_date,
    })
}

/// Helper used by dashboard to fetch active savings progress map cleanly without diverging queries.
pub fn summarize_goal_progress(conn: &Connection) -> AppResult<HashMap<String, SavingsGoalRecord>> {
    let goals = list_savings_goals(conn, false)?;
    Ok(goals.into_iter().map(|g| (g.id.clone(), g)).collect())
}
