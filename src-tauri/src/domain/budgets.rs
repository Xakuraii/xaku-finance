use std::collections::{HashMap, HashSet};
use std::str::FromStr;

use chrono::{NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::money::{format_money, parse_money};
use crate::domain::periods::{month_end, next_period_bounds, resolve_period, PeriodKind};
use crate::domain::settings::{get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialPeriodRecord {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub start_date: String,
    pub end_date: String,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateFinancialPeriodInput {
    pub name: String,
    pub kind: Option<String>,
    pub start_date: String,
    pub end_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetCategoryInfo {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub icon: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetPeriodRecord {
    pub id: String,
    pub period_start: String,
    pub period_end: String,
    pub base_amount_minor: i64,
    pub base_amount: String,
    pub rollover_in_minor: i64,
    pub rollover_in: String,
    pub spent_minor: i64,
    pub spent: String,
    pub rollover_out_minor: i64,
    pub rollover_out: String,
    pub total_available_minor: i64,
    pub total_available: String,
    pub remaining_minor: i64,
    pub remaining: String,
    pub spent_percentage: f64,
    pub status: String,
    pub health_status: String,
    pub computed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetRecord {
    pub id: String,
    pub name: String,
    pub category: BudgetCategoryInfo,
    pub currency: String,
    pub period_type: String,
    pub display_period_kind: Option<String>,
    pub is_recurring: bool,
    pub custom_period_id: Option<String>,
    pub base_amount_minor: i64,
    pub base_amount: String,
    pub rollover_enabled: bool,
    pub rollover_cap_minor: Option<i64>,
    pub rollover_cap: Option<String>,
    pub is_flexible: bool,
    pub warn_at_percent: String,
    pub alert_at_percent: String,
    pub is_archived: bool,
    pub starts_on: String,
    pub ends_on: Option<String>,
    pub current_period: Option<BudgetPeriodRecord>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateBudgetInput {
    pub name: String,
    pub category_id: String,
    pub amount: String,
    pub currency: String,
    pub period_type: Option<String>,
    pub display_period_kind: Option<String>,
    pub is_recurring: Option<bool>,
    pub custom_period_id: Option<String>,
    pub rollover_enabled: Option<bool>,
    pub rollover_cap: Option<String>,
    pub is_flexible: Option<bool>,
    pub warn_at_percent: Option<String>,
    pub alert_at_percent: Option<String>,
    pub starts_on: Option<String>,
    pub ends_on: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateBudgetInput {
    pub name: Option<String>,
    pub amount: Option<String>,
    pub rollover_enabled: Option<bool>,
    pub rollover_cap: Option<Option<String>>,
    pub is_flexible: Option<bool>,
    pub is_recurring: Option<bool>,
    pub display_period_kind: Option<Option<String>>,
    pub warn_at_percent: Option<String>,
    pub alert_at_percent: Option<String>,
    pub ends_on: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetOverviewItem {
    pub id: String,
    pub name: String,
    pub category: BudgetCategoryInfo,
    pub currency: String,
    pub spent: String,
    pub spent_minor: i64,
    pub total_available: String,
    pub total_available_minor: i64,
    pub remaining: String,
    pub remaining_minor: i64,
    pub spent_percentage: f64,
    pub health_status: String,
    pub is_flexible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetOverview {
    pub currency: String,
    pub total_budgeted_minor: i64,
    pub total_budgeted: String,
    pub total_spent_minor: i64,
    pub total_spent: String,
    pub total_remaining_minor: i64,
    pub total_remaining: String,
    pub budgets: Vec<BudgetOverviewItem>,
}

pub fn list_financial_periods(conn: &Connection) -> AppResult<Vec<FinancialPeriodRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, kind, start_date, end_date, is_active, created_at, updated_at
         FROM financial_period
         ORDER BY start_date DESC, created_at DESC;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(FinancialPeriodRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                start_date: r.get(3)?,
                end_date: r.get(4)?,
                is_active: r.get::<_, i64>(5)? != 0,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn create_financial_period(
    conn: &mut Connection,
    input: CreateFinancialPeriodInput,
) -> AppResult<FinancialPeriodRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Financial period name cannot be empty",
        ));
    }
    let kind = input.kind.unwrap_or_else(|| "custom".to_string());
    if !matches!(
        kind.as_str(),
        "calendar_month" | "calendar_week" | "calendar_year" | "custom"
    ) {
        return Err(AppError::validation_field(
            "kind",
            "Invalid financial period kind",
        ));
    }
    let start = NaiveDate::parse_from_str(input.start_date.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("start_date", "Expected YYYY-MM-DD"))?;
    let end = NaiveDate::parse_from_str(input.end_date.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("end_date", "Expected YYYY-MM-DD"))?;
    if end < start {
        return Err(AppError::validation_field(
            "end_date",
            "End date must be on or after start date",
        ));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO financial_period (id, name, kind, start_date, end_date, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6);",
        params![
            id,
            name,
            kind,
            start.format("%Y-%m-%d").to_string(),
            end.format("%Y-%m-%d").to_string(),
            now
        ],
    )?;

    Ok(FinancialPeriodRecord {
        id,
        name: name.to_string(),
        kind,
        start_date: start.format("%Y-%m-%d").to_string(),
        end_date: end.format("%Y-%m-%d").to_string(),
        is_active: true,
        created_at: now.clone(),
        updated_at: now,
    })
}

fn parse_percent(raw: Option<String>, default_str: &str, field: &str) -> AppResult<Decimal> {
    let val_str = raw.unwrap_or_else(|| default_str.to_string());
    let dec = Decimal::from_str(val_str.trim())
        .map_err(|_| AppError::validation_field(field, "Invalid percentage value"))?;
    if dec <= Decimal::ZERO || dec > Decimal::from(1000) {
        return Err(AppError::validation_field(
            field,
            "Percentage must be > 0 and <= 1000",
        ));
    }
    Ok(dec.round_dp(2))
}

/// Collect a category ID plus all of its descendant category IDs using an in-memory map.
fn collect_category_tree_ids(conn: &Connection) -> AppResult<HashMap<String, Vec<String>>> {
    let mut stmt = conn.prepare("SELECT id, parent_id FROM category;")?;
    let pairs = stmt
        .query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut children: HashMap<String, Vec<String>> = HashMap::new();
    let mut all_ids = Vec::with_capacity(pairs.len());
    for (id, parent) in pairs {
        all_ids.push(id.clone());
        if let Some(p) = parent {
            children.entry(p).or_default().push(id);
        }
    }

    let mut result = HashMap::new();
    for root in all_ids {
        let mut stack = vec![root.clone()];
        let mut seen = HashSet::new();
        let mut collected = Vec::new();
        while let Some(curr) = stack.pop() {
            if !seen.insert(curr.clone()) {
                continue;
            }
            collected.push(curr.clone());
            if let Some(kids) = children.get(&curr) {
                for kid in kids {
                    stack.push(kid.clone());
                }
            }
        }
        result.insert(root, collected);
    }
    Ok(result)
}

/// Compute exact expense spend (`minor_units`) for a category tree, currency, and inclusive date range
/// from completed, non-archived expense transactions (both standard and split transactions).
pub(crate) fn compute_category_spent_minor(
    conn: &Connection,
    category_ids: &[String],
    currency: &str,
    start: NaiveDate,
    end: NaiveDate,
) -> AppResult<i64> {
    if category_ids.is_empty() {
        return Ok(0);
    }
    let start_s = start.format("%Y-%m-%d").to_string();
    let end_s = end.format("%Y-%m-%d").to_string();
    let placeholders: Vec<String> = (4..4 + category_ids.len())
        .map(|i| format!("?{i}"))
        .collect();
    let in_clause = placeholders.join(", ");

    let sql = format!(
        "SELECT
            COALESCE((
                SELECT SUM(t.amount_minor)
                FROM txn_transaction t
                WHERE t.is_archived = 0
                  AND t.status = 'completed'
                  AND t.transaction_type = 'expense'
                  AND t.is_split = 0
                  AND t.currency_code = ?1
                  AND t.occurred_on >= ?2
                  AND t.occurred_on <= ?3
                  AND t.category_id IN ({in_clause})
            ), 0)
            +
            COALESCE((
                SELECT SUM(s.amount_minor)
                FROM txn_transaction_split s
                JOIN txn_transaction t ON t.id = s.transaction_id
                WHERE t.is_archived = 0
                  AND t.status = 'completed'
                  AND t.transaction_type = 'expense'
                  AND t.is_split = 1
                  AND t.currency_code = ?1
                  AND t.occurred_on >= ?2
                  AND t.occurred_on <= ?3
                  AND s.category_id IN ({in_clause})
            ), 0);"
    );

    let mut stmt = conn.prepare(&sql)?;
    let mut param_values: Vec<&dyn rusqlite::ToSql> = Vec::with_capacity(3 + category_ids.len());
    param_values.push(&currency);
    param_values.push(&start_s);
    param_values.push(&end_s);
    for id in category_ids {
        param_values.push(id);
    }

    let spent: i64 = stmt.query_row(rusqlite::params_from_iter(param_values), |r| r.get(0))?;
    Ok(spent)
}

fn compute_health_status(
    total_available_minor: i64,
    spent_minor: i64,
    warn_at: Decimal,
    alert_at: Decimal,
) -> (f64, String) {
    if total_available_minor <= 0 {
        if spent_minor > 0 {
            return (100.0, "over_budget".to_string());
        }
        return (0.0, "on_track".to_string());
    }

    let pct_dec = (Decimal::from(spent_minor) * Decimal::from(100)
        / Decimal::from(total_available_minor))
    .round_dp(2);
    let pct_f64 = pct_dec.to_string().parse::<f64>().unwrap_or(0.0);

    let status = if spent_minor > total_available_minor {
        "over_budget"
    } else if pct_dec >= alert_at {
        "alert"
    } else if pct_dec >= warn_at {
        "warning"
    } else {
        "on_track"
    };
    (pct_f64, status.to_string())
}

fn format_budget_period_row(
    row: &RawBudgetPeriod,
    live_spent_minor: i64,
    minor_unit: u8,
    warn_at: Decimal,
    alert_at: Decimal,
) -> BudgetPeriodRecord {
    let spent = if row.status == "closed" {
        row.spent_minor
    } else {
        live_spent_minor
    };
    let total_available = row.base_amount_minor.saturating_add(row.rollover_in_minor);
    let remaining = total_available.saturating_sub(spent);
    let (spent_percentage, health_status) =
        compute_health_status(total_available, spent, warn_at, alert_at);

    BudgetPeriodRecord {
        id: row.id.clone(),
        period_start: row.period_start.clone(),
        period_end: row.period_end.clone(),
        base_amount_minor: row.base_amount_minor,
        base_amount: format_money(row.base_amount_minor, minor_unit),
        rollover_in_minor: row.rollover_in_minor,
        rollover_in: format_money(row.rollover_in_minor, minor_unit),
        spent_minor: spent,
        spent: format_money(spent, minor_unit),
        rollover_out_minor: row.rollover_out_minor,
        rollover_out: format_money(row.rollover_out_minor, minor_unit),
        total_available_minor: total_available,
        total_available: format_money(total_available, minor_unit),
        remaining_minor: remaining,
        remaining: format_money(remaining, minor_unit),
        spent_percentage,
        status: row.status.clone(),
        health_status,
        computed_at: row.computed_at.clone(),
    }
}

#[derive(Debug, Clone)]
struct RawBudget {
    id: String,
    name: String,
    category_id: String,
    category_name: String,
    category_kind: String,
    category_icon: Option<String>,
    category_color: Option<String>,
    currency: String,
    period_type: String,
    display_period_kind: Option<String>,
    is_recurring: bool,
    custom_period_id: Option<String>,
    base_amount_minor: i64,
    rollover_enabled: bool,
    rollover_cap_minor: Option<i64>,
    is_flexible: bool,
    warn_at_percent: String,
    alert_at_percent: String,
    is_archived: bool,
    starts_on: String,
    ends_on: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Clone)]
struct RawBudgetPeriod {
    id: String,
    #[allow(dead_code)]
    budget_id: String,
    period_start: String,
    period_end: String,
    base_amount_minor: i64,
    rollover_in_minor: i64,
    spent_minor: i64,
    rollover_out_minor: i64,
    status: String,
    computed_at: Option<String>,
}

fn validate_display_period_kind(kind: &str) -> AppResult<()> {
    match kind {
        "daily" | "weekly" | "monthly" | "yearly" | "custom" => Ok(()),
        _ => Err(AppError::validation_field(
            "display_period_kind",
            "Display period kind must be 'daily', 'weekly', 'monthly', 'yearly', or 'custom'",
        )),
    }
}

fn load_budget_row(conn: &Connection, budget_id: &str) -> AppResult<RawBudget> {
    conn.query_row(
        "SELECT b.id, b.name, b.category_id, c.name, c.kind, c.icon, c.color,
                b.currency_code, b.period_type, b.custom_period_id, b.base_amount_minor,
                b.rollover_enabled, b.rollover_cap_minor, b.is_flexible,
                b.warn_at_percent, b.alert_at_percent, b.is_archived,
                b.starts_on, b.ends_on, b.created_at, b.updated_at,
                b.is_recurring, b.display_period_kind
         FROM budget b
         JOIN category c ON c.id = b.category_id
         WHERE b.id = ?1;",
        params![budget_id],
        |r| {
            let period_type: String = r.get(8)?;
            let display_period_kind: Option<String> = r
                .get::<_, Option<String>>(22)?
                .filter(|s| !s.trim().is_empty());
            Ok(RawBudget {
                id: r.get(0)?,
                name: r.get(1)?,
                category_id: r.get(2)?,
                category_name: r.get(3)?,
                category_kind: r.get(4)?,
                category_icon: r.get(5)?,
                category_color: r.get(6)?,
                currency: r.get(7)?,
                period_type,
                display_period_kind,
                is_recurring: r.get::<_, i64>(21).unwrap_or(1) != 0,
                custom_period_id: r.get(9)?,
                base_amount_minor: r.get(10)?,
                rollover_enabled: r.get::<_, i64>(11)? != 0,
                rollover_cap_minor: r.get(12)?,
                is_flexible: r.get::<_, i64>(13)? != 0,
                warn_at_percent: r.get(14)?,
                alert_at_percent: r.get(15)?,
                is_archived: r.get::<_, i64>(16)? != 0,
                starts_on: r.get(17)?,
                ends_on: r.get(18)?,
                created_at: r.get(19)?,
                updated_at: r.get(20)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Budget '{budget_id}' not found")))
}

fn ensure_current_period_for_budget_tx(
    tx: &Transaction<'_>,
    budget: &RawBudget,
    today: NaiveDate,
    timezone: &str,
    week_start: i64,
    category_tree: &HashMap<String, Vec<String>>,
) -> AppResult<RawBudgetPeriod> {
    let ledger_seq: i64 = tx
        .query_row("SELECT ledger_seq FROM workspace LIMIT 1;", [], |r| {
            r.get(0)
        })
        .unwrap_or(0);

    // 1. Check existing latest period for this budget.
    let existing: Option<RawBudgetPeriod> = tx
        .query_row(
            "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                    rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
             FROM budget_period
             WHERE budget_id = ?1
             ORDER BY period_start DESC
             LIMIT 1;",
            params![budget.id],
            |r| {
                Ok(RawBudgetPeriod {
                    id: r.get(0)?,
                    budget_id: r.get(1)?,
                    period_start: r.get(2)?,
                    period_end: r.get(3)?,
                    base_amount_minor: r.get(4)?,
                    rollover_in_minor: r.get(5)?,
                    spent_minor: r.get(6)?,
                    rollover_out_minor: r.get(7)?,
                    status: r.get(8)?,
                    computed_at: r.get(9)?,
                })
            },
        )
        .optional()?;

    let cat_ids = category_tree
        .get(&budget.category_id)
        .cloned()
        .unwrap_or_else(|| vec![budget.category_id.clone()]);

    if existing.is_none() {
        let range = match budget.period_type.as_str() {
            "monthly" => {
                let starts_on = NaiveDate::parse_from_str(&budget.starts_on, "%Y-%m-%d")
                    .map_err(|e| AppError::Database(format!("Corrupt starts_on: {e}")))?;
                let anchor = if starts_on <= today { today } else { starts_on };
                resolve_period(
                    PeriodKind::CalendarMonth,
                    timezone,
                    Some(anchor),
                    None,
                    None,
                    week_start,
                )?
            }
            "weekly" => {
                let starts_on = NaiveDate::parse_from_str(&budget.starts_on, "%Y-%m-%d")
                    .map_err(|e| AppError::Database(format!("Corrupt starts_on: {e}")))?;
                let anchor = if starts_on <= today { today } else { starts_on };
                resolve_period(
                    PeriodKind::CalendarWeek,
                    timezone,
                    Some(anchor),
                    None,
                    None,
                    week_start,
                )?
            }
            "custom" => {
                let fp_id = budget.custom_period_id.as_deref().ok_or_else(|| {
                    AppError::Database("Custom budget missing custom_period_id".into())
                })?;
                let (s, e): (String, String) = tx.query_row(
                    "SELECT start_date, end_date FROM financial_period WHERE id = ?1;",
                    params![fp_id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )?;
                crate::domain::periods::DateRange {
                    start: NaiveDate::parse_from_str(&s, "%Y-%m-%d").map_err(|err| {
                        AppError::Database(format!("Invalid period start: {err}"))
                    })?,
                    end: NaiveDate::parse_from_str(&e, "%Y-%m-%d")
                        .map_err(|err| AppError::Database(format!("Invalid period end: {err}")))?,
                }
            }
            other => {
                return Err(AppError::Database(format!(
                    "Unsupported period_type '{other}'"
                )));
            }
        };

        let id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let ps = range.start.format("%Y-%m-%d").to_string();
        let pe = range.end.format("%Y-%m-%d").to_string();
        let spent_minor =
            compute_category_spent_minor(tx, &cat_ids, &budget.currency, range.start, range.end)?;

        tx.execute(
            "INSERT INTO budget_period (
                id, budget_id, period_start, period_end, base_amount_minor,
                rollover_in_minor, spent_minor, rollover_out_minor, status,
                ledger_seq, computed_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, 0, 'open', ?7, NULL, ?8, ?8);",
            params![
                id,
                budget.id,
                ps,
                pe,
                budget.base_amount_minor,
                spent_minor,
                ledger_seq,
                now
            ],
        )?;

        return Ok(RawBudgetPeriod {
            id,
            budget_id: budget.id.clone(),
            period_start: ps,
            period_end: pe,
            base_amount_minor: budget.base_amount_minor,
            rollover_in_minor: 0,
            spent_minor,
            rollover_out_minor: 0,
            status: "open".to_string(),
            computed_at: None,
        });
    }

    let mut current = existing.expect("checked is_some above");

    // 2. Automatically catch up and close any expired recurring open periods before today.
    if budget.is_recurring && matches!(budget.period_type.as_str(), "monthly" | "weekly") {
        let mut iterations = 0usize;
        while current.status == "open" && iterations < 36 {
            let curr_end = NaiveDate::parse_from_str(&current.period_end, "%Y-%m-%d")
                .map_err(|e| AppError::Database(format!("Invalid period_end: {e}")))?;
            if curr_end >= today {
                break;
            }
            // Check budget ends_on before advancing into a closed-out range.
            let next = close_period_internal(tx, budget, &current, &cat_ids, ledger_seq, false)?;
            match next {
                Some(n) => current = n,
                None => {
                    // Refresh current after closing when custom or ended.
                    current = tx.query_row(
                        "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                                rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
                         FROM budget_period WHERE id = ?1;",
                        params![current.id],
                        |r| {
                            Ok(RawBudgetPeriod {
                                id: r.get(0)?,
                                budget_id: r.get(1)?,
                                period_start: r.get(2)?,
                                period_end: r.get(3)?,
                                base_amount_minor: r.get(4)?,
                                rollover_in_minor: r.get(5)?,
                                spent_minor: r.get(6)?,
                                rollover_out_minor: r.get(7)?,
                                status: r.get(8)?,
                                computed_at: r.get(9)?,
                            })
                        },
                    )?;
                    break;
                }
            }
            iterations += 1;
        }
    }

    Ok(current)
}

fn close_period_internal(
    tx: &Transaction<'_>,
    budget: &RawBudget,
    period: &RawBudgetPeriod,
    cat_ids: &[String],
    ledger_seq: i64,
    force_next: bool,
) -> AppResult<Option<RawBudgetPeriod>> {
    if period.status == "closed" {
        return Err(AppError::Conflict("Budget period is already closed".into()));
    }
    let start = NaiveDate::parse_from_str(&period.period_start, "%Y-%m-%d")
        .map_err(|e| AppError::Database(format!("Invalid period_start: {e}")))?;
    let end = NaiveDate::parse_from_str(&period.period_end, "%Y-%m-%d")
        .map_err(|e| AppError::Database(format!("Invalid period_end: {e}")))?;

    let spent_minor = compute_category_spent_minor(tx, cat_ids, &budget.currency, start, end)?;
    let total_available = period
        .base_amount_minor
        .saturating_add(period.rollover_in_minor);
    let remaining = total_available.saturating_sub(spent_minor);

    // Positive-only rollover with optional cap.
    let rollover_out = if budget.rollover_enabled && remaining > 0 {
        match budget.rollover_cap_minor {
            Some(cap) => remaining.min(cap),
            None => remaining,
        }
    } else {
        0
    };

    let now = Utc::now().to_rfc3339();
    tx.execute(
        "UPDATE budget_period
         SET spent_minor = ?1,
             rollover_out_minor = ?2,
             status = 'closed',
             ledger_seq = ?3,
             computed_at = ?4,
             updated_at = ?4
         WHERE id = ?5;",
        params![spent_minor, rollover_out, ledger_seq, now, period.id],
    )?;

    if !budget.is_recurring || !matches!(budget.period_type.as_str(), "monthly" | "weekly") {
        return Ok(None);
    }

    let next_bounds = next_period_bounds(&budget.period_type, start, end)?;
    if let Some(ends_on_str) = &budget.ends_on {
        if let Ok(ends_on) = NaiveDate::parse_from_str(ends_on_str, "%Y-%m-%d") {
            if next_bounds.start > ends_on && !force_next {
                return Ok(None);
            }
        }
    }

    let next_start_str = next_bounds.start.format("%Y-%m-%d").to_string();
    let next_end_str = next_bounds.end.format("%Y-%m-%d").to_string();
    let next_spent = compute_category_spent_minor(
        tx,
        cat_ids,
        &budget.currency,
        next_bounds.start,
        next_bounds.end,
    )?;

    let existing_next: Option<String> = tx
        .query_row(
            "SELECT id FROM budget_period WHERE budget_id = ?1 AND period_start = ?2;",
            params![budget.id, next_start_str],
            |r| r.get(0),
        )
        .optional()?;

    let next_id = if let Some(eid) = existing_next {
        eid
    } else {
        let nid = uuid::Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO budget_period (
                id, budget_id, period_start, period_end, base_amount_minor,
                rollover_in_minor, spent_minor, rollover_out_minor, status,
                ledger_seq, computed_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 'open', ?8, NULL, ?9, ?9);",
            params![
                nid,
                budget.id,
                next_start_str,
                next_end_str,
                budget.base_amount_minor,
                rollover_out,
                next_spent,
                ledger_seq,
                now
            ],
        )?;

        tx.execute(
            "INSERT OR IGNORE INTO budget_rollover (id, budget_period_id, source_period_id, amount_minor, computed_at)
             VALUES (?1, ?2, ?3, ?4, ?5);",
            params![
                uuid::Uuid::new_v4().to_string(),
                nid,
                period.id,
                rollover_out,
                now
            ],
        )?;
        nid
    };

    Ok(Some(RawBudgetPeriod {
        id: next_id,
        budget_id: budget.id.clone(),
        period_start: next_start_str,
        period_end: next_end_str,
        base_amount_minor: budget.base_amount_minor,
        rollover_in_minor: rollover_out,
        spent_minor: next_spent,
        rollover_out_minor: 0,
        status: "open".to_string(),
        computed_at: None,
    }))
}

fn assemble_budget_record(
    conn: &Connection,
    raw: &RawBudget,
    current_period: Option<&RawBudgetPeriod>,
    minor_unit: u8,
    category_tree: &HashMap<String, Vec<String>>,
) -> AppResult<BudgetRecord> {
    let warn_at = Decimal::from_str(&raw.warn_at_percent).unwrap_or_else(|_| Decimal::from(80));
    let alert_at = Decimal::from_str(&raw.alert_at_percent).unwrap_or_else(|_| Decimal::from(100));

    let period_rec = if let Some(cp) = current_period {
        let live_spent = if cp.status == "open" {
            let s = NaiveDate::parse_from_str(&cp.period_start, "%Y-%m-%d")
                .map_err(|e| AppError::Database(format!("Invalid period_start: {e}")))?;
            let e = NaiveDate::parse_from_str(&cp.period_end, "%Y-%m-%d")
                .map_err(|err| AppError::Database(format!("Invalid period_end: {err}")))?;
            let cat_ids = category_tree
                .get(&raw.category_id)
                .cloned()
                .unwrap_or_else(|| vec![raw.category_id.clone()]);
            compute_category_spent_minor(conn, &cat_ids, &raw.currency, s, e)?
        } else {
            cp.spent_minor
        };
        Some(format_budget_period_row(
            cp, live_spent, minor_unit, warn_at, alert_at,
        ))
    } else {
        None
    };

    Ok(BudgetRecord {
        id: raw.id.clone(),
        name: raw.name.clone(),
        category: BudgetCategoryInfo {
            id: raw.category_id.clone(),
            name: raw.category_name.clone(),
            kind: raw.category_kind.clone(),
            icon: raw.category_icon.clone(),
            color: raw.category_color.clone(),
        },
        currency: raw.currency.clone(),
        period_type: raw.period_type.clone(),
        display_period_kind: raw.display_period_kind.clone(),
        is_recurring: raw.is_recurring,
        custom_period_id: raw.custom_period_id.clone(),
        base_amount_minor: raw.base_amount_minor,
        base_amount: format_money(raw.base_amount_minor, minor_unit),
        rollover_enabled: raw.rollover_enabled,
        rollover_cap_minor: raw.rollover_cap_minor,
        rollover_cap: raw.rollover_cap_minor.map(|c| format_money(c, minor_unit)),
        is_flexible: raw.is_flexible,
        warn_at_percent: raw.warn_at_percent.clone(),
        alert_at_percent: raw.alert_at_percent.clone(),
        is_archived: raw.is_archived,
        starts_on: raw.starts_on.clone(),
        ends_on: raw.ends_on.clone(),
        current_period: period_rec,
        created_at: raw.created_at.clone(),
        updated_at: raw.updated_at.clone(),
    })
}

pub fn list_budgets(conn: &mut Connection, include_archived: bool) -> AppResult<Vec<BudgetRecord>> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let category_tree = collect_category_tree_ids(conn)?;

    let raw_budgets = {
        let sql = if include_archived {
            "SELECT b.id, b.name, b.category_id, c.name, c.kind, c.icon, c.color,
                    b.currency_code, b.period_type, b.custom_period_id, b.base_amount_minor,
                    b.rollover_enabled, b.rollover_cap_minor, b.is_flexible,
                    b.warn_at_percent, b.alert_at_percent, b.is_archived,
                    b.starts_on, b.ends_on, b.created_at, b.updated_at,
                    b.is_recurring, b.display_period_kind
             FROM budget b
             JOIN category c ON c.id = b.category_id
             ORDER BY b.is_archived ASC, c.sort_order ASC, b.name ASC;"
        } else {
            "SELECT b.id, b.name, b.category_id, c.name, c.kind, c.icon, c.color,
                    b.currency_code, b.period_type, b.custom_period_id, b.base_amount_minor,
                    b.rollover_enabled, b.rollover_cap_minor, b.is_flexible,
                    b.warn_at_percent, b.alert_at_percent, b.is_archived,
                    b.starts_on, b.ends_on, b.created_at, b.updated_at,
                    b.is_recurring, b.display_period_kind
             FROM budget b
             JOIN category c ON c.id = b.category_id
             WHERE b.is_archived = 0
             ORDER BY c.sort_order ASC, b.name ASC;"
        };
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt
            .query_map([], |r| {
                let period_type: String = r.get(8)?;
                let display_period_kind: Option<String> = r
                    .get::<_, Option<String>>(22)?
                    .filter(|s| !s.trim().is_empty());
                Ok(RawBudget {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    category_id: r.get(2)?,
                    category_name: r.get(3)?,
                    category_kind: r.get(4)?,
                    category_icon: r.get(5)?,
                    category_color: r.get(6)?,
                    currency: r.get(7)?,
                    period_type,
                    display_period_kind,
                    is_recurring: r.get::<_, i64>(21).unwrap_or(1) != 0,
                    custom_period_id: r.get(9)?,
                    base_amount_minor: r.get(10)?,
                    rollover_enabled: r.get::<_, i64>(11)? != 0,
                    rollover_cap_minor: r.get(12)?,
                    is_flexible: r.get::<_, i64>(13)? != 0,
                    warn_at_percent: r.get(14)?,
                    alert_at_percent: r.get(15)?,
                    is_archived: r.get::<_, i64>(16)? != 0,
                    starts_on: r.get(17)?,
                    ends_on: r.get(18)?,
                    created_at: r.get(19)?,
                    updated_at: r.get(20)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let tx = conn.transaction()?;
    let mut periods_map: HashMap<String, RawBudgetPeriod> = HashMap::new();
    for b in &raw_budgets {
        if !b.is_archived {
            let p = ensure_current_period_for_budget_tx(
                &tx,
                b,
                today,
                &ws.timezone,
                ws.week_start,
                &category_tree,
            )?;
            periods_map.insert(b.id.clone(), p);
        }
    }
    tx.commit()?;

    let mut minor_cache: HashMap<String, u8> = HashMap::new();
    let mut results = Vec::with_capacity(raw_budgets.len());
    for b in &raw_budgets {
        let minor_unit = if let Some(&m) = minor_cache.get(&b.currency) {
            m
        } else {
            let m = get_currency_minor_unit(conn, &b.currency)?;
            minor_cache.insert(b.currency.clone(), m);
            m
        };
        let cp = periods_map.get(&b.id);
        results.push(assemble_budget_record(
            conn,
            b,
            cp,
            minor_unit,
            &category_tree,
        )?);
    }
    Ok(results)
}

pub fn create_budget(conn: &mut Connection, input: CreateBudgetInput) -> AppResult<BudgetRecord> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;

    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Budget name cannot be empty",
        ));
    }

    let (cat_kind, cat_archived): (String, bool) = conn
        .query_row(
            "SELECT kind, is_archived FROM category WHERE id = ?1;",
            params![input.category_id],
            |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Category '{}' not found", input.category_id)))?;
    if cat_kind != "expense" {
        return Err(AppError::validation_field(
            "category_id",
            "Budgets can only track expense categories",
        ));
    }
    if cat_archived {
        return Err(AppError::validation_field(
            "category_id",
            "Cannot create a budget for an archived category",
        ));
    }

    let currency = input.currency.trim().to_ascii_uppercase();
    let minor_unit = get_currency_minor_unit(conn, &currency)?;
    let base_money = parse_money(&input.amount, &currency, minor_unit)?;
    if base_money.amount_minor < 0 {
        return Err(AppError::validation_field(
            "amount",
            "Budget base amount cannot be negative",
        ));
    }

    let period_type = input.period_type.unwrap_or_else(|| "monthly".to_string());
    if !matches!(period_type.as_str(), "monthly" | "weekly" | "custom") {
        return Err(AppError::validation_field(
            "period_type",
            "Period type must be 'monthly', 'weekly', or 'custom'",
        ));
    }
    if period_type == "custom" && input.custom_period_id.is_none() {
        return Err(AppError::validation_field(
            "custom_period_id",
            "Custom budgets require custom_period_id",
        ));
    }
    if let Some(ref fp_id) = input.custom_period_id {
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM financial_period WHERE id = ?1);",
            params![fp_id],
            |r| r.get(0),
        )?;
        if !exists {
            return Err(AppError::NotFound(format!(
                "FinancialPeriod '{fp_id}' not found"
            )));
        }
    }

    let rollover_enabled = input.rollover_enabled.unwrap_or(false);
    let rollover_cap_minor = match input.rollover_cap {
        Some(ref s) if !s.trim().is_empty() => {
            let cap = parse_money(s, &currency, minor_unit)?;
            if cap.amount_minor < 0 {
                return Err(AppError::validation_field(
                    "rollover_cap",
                    "Rollover cap cannot be negative",
                ));
            }
            Some(cap.amount_minor)
        }
        _ => None,
    };

    let warn_dec = parse_percent(input.warn_at_percent, "80.00", "warn_at_percent")?;
    let alert_dec = parse_percent(input.alert_at_percent, "100.00", "alert_at_percent")?;
    if warn_dec > alert_dec {
        return Err(AppError::validation_field(
            "warn_at_percent",
            "Warning threshold cannot exceed alert threshold",
        ));
    }

    let starts_on = match input.starts_on {
        Some(ref s) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("starts_on", "Expected YYYY-MM-DD"))?;
            d
        }
        _ => NaiveDate::from_ymd_opt(today.year(), today.month(), 1)
            .ok_or_else(|| AppError::Internal("Invalid default starts_on".into()))?,
    };
    let ends_on = match input.ends_on {
        Some(ref s) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("ends_on", "Expected YYYY-MM-DD"))?;
            if d < starts_on {
                return Err(AppError::validation_field(
                    "ends_on",
                    "ends_on must be on or after starts_on",
                ));
            }
            Some(d)
        }
        _ => None,
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let category_tree = collect_category_tree_ids(conn)?;

    let display_period_kind = match input.display_period_kind {
        Some(ref k) if !k.trim().is_empty() => {
            let trimmed = k.trim().to_ascii_lowercase();
            validate_display_period_kind(&trimmed)?;
            Some(trimmed)
        }
        _ => Some(period_type.clone()),
    };
    let is_recurring = input.is_recurring.unwrap_or(period_type != "custom");

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO budget (
            id, name, category_id, currency_code, period_type, custom_period_id,
            base_amount_minor, rollover_enabled, rollover_cap_minor, is_flexible,
            warn_at_percent, alert_at_percent, is_archived, starts_on, ends_on,
            is_recurring, display_period_kind, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, ?13, ?14, ?15, ?16, ?17, ?17);",
        params![
            id,
            name,
            input.category_id,
            currency,
            period_type,
            input.custom_period_id,
            base_money.amount_minor,
            i64::from(rollover_enabled),
            rollover_cap_minor,
            i64::from(input.is_flexible.unwrap_or(true)),
            warn_dec.to_string(),
            alert_dec.to_string(),
            starts_on.format("%Y-%m-%d").to_string(),
            ends_on.map(|d| d.format("%Y-%m-%d").to_string()),
            i64::from(is_recurring),
            display_period_kind,
            now
        ],
    )?;
    tx.commit()?;

    let raw = load_budget_row(conn, &id)?;
    let tx2 = conn.transaction()?;
    let cp = ensure_current_period_for_budget_tx(
        &tx2,
        &raw,
        today,
        &ws.timezone,
        ws.week_start,
        &category_tree,
    )?;
    tx2.commit()?;

    assemble_budget_record(conn, &raw, Some(&cp), minor_unit, &category_tree)
}

use chrono::Datelike;

pub fn update_budget(
    conn: &mut Connection,
    budget_id: &str,
    input: UpdateBudgetInput,
) -> AppResult<BudgetRecord> {
    let existing = load_budget_row(conn, budget_id)?;
    let minor_unit = get_currency_minor_unit(conn, &existing.currency)?;
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let category_tree = collect_category_tree_ids(conn)?;

    let name = match input.name {
        Some(n) => {
            let trimmed = n.trim();
            if trimmed.is_empty() {
                return Err(AppError::validation_field(
                    "name",
                    "Budget name cannot be empty",
                ));
            }
            trimmed.to_string()
        }
        None => existing.name.clone(),
    };

    let base_amount_minor = match input.amount {
        Some(a) => {
            let m = parse_money(&a, &existing.currency, minor_unit)?;
            if m.amount_minor < 0 {
                return Err(AppError::validation_field(
                    "amount",
                    "Budget base amount cannot be negative",
                ));
            }
            m.amount_minor
        }
        None => existing.base_amount_minor,
    };

    let rollover_enabled = input.rollover_enabled.unwrap_or(existing.rollover_enabled);
    let rollover_cap_minor = match input.rollover_cap {
        Some(Some(s)) if !s.trim().is_empty() => {
            let m = parse_money(&s, &existing.currency, minor_unit)?;
            if m.amount_minor < 0 {
                return Err(AppError::validation_field(
                    "rollover_cap",
                    "Rollover cap cannot be negative",
                ));
            }
            Some(m.amount_minor)
        }
        Some(_) => None,
        None => existing.rollover_cap_minor,
    };
    let is_flexible = input.is_flexible.unwrap_or(existing.is_flexible);

    let warn_dec = match input.warn_at_percent {
        Some(w) => parse_percent(Some(w), "80.00", "warn_at_percent")?,
        None => Decimal::from_str(&existing.warn_at_percent).unwrap_or_else(|_| Decimal::from(80)),
    };
    let alert_dec = match input.alert_at_percent {
        Some(a) => parse_percent(Some(a), "100.00", "alert_at_percent")?,
        None => {
            Decimal::from_str(&existing.alert_at_percent).unwrap_or_else(|_| Decimal::from(100))
        }
    };
    if warn_dec > alert_dec {
        return Err(AppError::validation_field(
            "warn_at_percent",
            "Warning threshold cannot exceed alert threshold",
        ));
    }

    let ends_on = match input.ends_on {
        Some(Some(s)) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("ends_on", "Expected YYYY-MM-DD"))?;
            let starts = NaiveDate::parse_from_str(&existing.starts_on, "%Y-%m-%d")
                .map_err(|e| AppError::Database(format!("Corrupt starts_on: {e}")))?;
            if d < starts {
                return Err(AppError::validation_field(
                    "ends_on",
                    "ends_on must be on or after starts_on",
                ));
            }
            Some(d.format("%Y-%m-%d").to_string())
        }
        Some(_) => None,
        None => existing.ends_on.clone(),
    };

    let is_recurring = input.is_recurring.unwrap_or(existing.is_recurring);
    let display_period_kind = match input.display_period_kind {
        Some(Some(ref k)) if !k.trim().is_empty() => {
            let trimmed = k.trim().to_ascii_lowercase();
            validate_display_period_kind(&trimmed)?;
            Some(trimmed)
        }
        Some(_) => None,
        None => existing.display_period_kind.clone(),
    };

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE budget
         SET name = ?1, base_amount_minor = ?2, rollover_enabled = ?3,
             rollover_cap_minor = ?4, is_flexible = ?5, warn_at_percent = ?6,
             alert_at_percent = ?7, ends_on = ?8, is_recurring = ?9,
             display_period_kind = ?10, updated_at = ?11
         WHERE id = ?12;",
        params![
            name,
            base_amount_minor,
            i64::from(rollover_enabled),
            rollover_cap_minor,
            i64::from(is_flexible),
            warn_dec.to_string(),
            alert_dec.to_string(),
            ends_on,
            i64::from(is_recurring),
            display_period_kind,
            now,
            budget_id
        ],
    )?;

    // Keep the open current period's base_amount_minor aligned if updated.
    tx.execute(
        "UPDATE budget_period SET base_amount_minor = ?1, updated_at = ?2
         WHERE budget_id = ?3 AND status = 'open';",
        params![base_amount_minor, now, budget_id],
    )?;
    tx.commit()?;

    let updated = load_budget_row(conn, budget_id)?;
    let tx2 = conn.transaction()?;
    let cp = ensure_current_period_for_budget_tx(
        &tx2,
        &updated,
        today,
        &ws.timezone,
        ws.week_start,
        &category_tree,
    )?;
    tx2.commit()?;

    assemble_budget_record(conn, &updated, Some(&cp), minor_unit, &category_tree)
}

pub fn archive_budget(conn: &mut Connection, budget_id: &str) -> AppResult<BudgetRecord> {
    let raw = load_budget_row(conn, budget_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE budget SET is_archived = 1, updated_at = ?1 WHERE id = ?2;",
        params![now, budget_id],
    )?;
    let updated = load_budget_row(conn, budget_id)?;
    let category_tree = collect_category_tree_ids(conn)?;
    assemble_budget_record(conn, &updated, None, minor_unit, &category_tree)
}

pub fn list_budget_periods(
    conn: &Connection,
    budget_id: &str,
) -> AppResult<Vec<BudgetPeriodRecord>> {
    let raw = load_budget_row(conn, budget_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let warn_at = Decimal::from_str(&raw.warn_at_percent).unwrap_or_else(|_| Decimal::from(80));
    let alert_at = Decimal::from_str(&raw.alert_at_percent).unwrap_or_else(|_| Decimal::from(100));
    let category_tree = collect_category_tree_ids(conn)?;
    let cat_ids = category_tree
        .get(&raw.category_id)
        .cloned()
        .unwrap_or_else(|| vec![raw.category_id.clone()]);

    let mut stmt = conn.prepare(
        "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
         FROM budget_period
         WHERE budget_id = ?1
         ORDER BY period_start DESC;",
    )?;
    let raw_periods = stmt
        .query_map(params![budget_id], |r| {
            Ok(RawBudgetPeriod {
                id: r.get(0)?,
                budget_id: r.get(1)?,
                period_start: r.get(2)?,
                period_end: r.get(3)?,
                base_amount_minor: r.get(4)?,
                rollover_in_minor: r.get(5)?,
                spent_minor: r.get(6)?,
                rollover_out_minor: r.get(7)?,
                status: r.get(8)?,
                computed_at: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut out = Vec::with_capacity(raw_periods.len());
    for rp in raw_periods {
        let live_spent = if rp.status == "open" {
            let s = NaiveDate::parse_from_str(&rp.period_start, "%Y-%m-%d")
                .map_err(|e| AppError::Database(format!("Invalid period_start: {e}")))?;
            let e = NaiveDate::parse_from_str(&rp.period_end, "%Y-%m-%d")
                .map_err(|err| AppError::Database(format!("Invalid period_end: {err}")))?;
            compute_category_spent_minor(conn, &cat_ids, &raw.currency, s, e)?
        } else {
            rp.spent_minor
        };
        out.push(format_budget_period_row(
            &rp, live_spent, minor_unit, warn_at, alert_at,
        ));
    }
    Ok(out)
}

pub fn close_budget_period(
    conn: &mut Connection,
    budget_id: &str,
    period_id: Option<&str>,
) -> AppResult<BudgetPeriodRecord> {
    let raw = load_budget_row(conn, budget_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let warn_at = Decimal::from_str(&raw.warn_at_percent).unwrap_or_else(|_| Decimal::from(80));
    let alert_at = Decimal::from_str(&raw.alert_at_percent).unwrap_or_else(|_| Decimal::from(100));
    let category_tree = collect_category_tree_ids(conn)?;
    let cat_ids = category_tree
        .get(&raw.category_id)
        .cloned()
        .unwrap_or_else(|| vec![raw.category_id.clone()]);
    let ledger_seq: i64 = conn
        .query_row("SELECT ledger_seq FROM workspace LIMIT 1;", [], |r| {
            r.get(0)
        })
        .unwrap_or(0);

    let target_period: RawBudgetPeriod = if let Some(pid) = period_id {
        conn.query_row(
            "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                    rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
             FROM budget_period WHERE id = ?1 AND budget_id = ?2;",
            params![pid, budget_id],
            |r| {
                Ok(RawBudgetPeriod {
                    id: r.get(0)?,
                    budget_id: r.get(1)?,
                    period_start: r.get(2)?,
                    period_end: r.get(3)?,
                    base_amount_minor: r.get(4)?,
                    rollover_in_minor: r.get(5)?,
                    spent_minor: r.get(6)?,
                    rollover_out_minor: r.get(7)?,
                    status: r.get(8)?,
                    computed_at: r.get(9)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Budget period not found".into()))?
    } else {
        conn.query_row(
            "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                    rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
             FROM budget_period
             WHERE budget_id = ?1 AND status = 'open'
             ORDER BY period_start DESC LIMIT 1;",
            params![budget_id],
            |r| {
                Ok(RawBudgetPeriod {
                    id: r.get(0)?,
                    budget_id: r.get(1)?,
                    period_start: r.get(2)?,
                    period_end: r.get(3)?,
                    base_amount_minor: r.get(4)?,
                    rollover_in_minor: r.get(5)?,
                    spent_minor: r.get(6)?,
                    rollover_out_minor: r.get(7)?,
                    status: r.get(8)?,
                    computed_at: r.get(9)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("No open budget period to close".into()))?
    };

    let tx = conn.transaction()?;
    let _ = close_period_internal(&tx, &raw, &target_period, &cat_ids, ledger_seq, true)?;
    tx.commit()?;

    let closed_row: RawBudgetPeriod = conn.query_row(
        "SELECT id, budget_id, period_start, period_end, base_amount_minor,
                rollover_in_minor, spent_minor, rollover_out_minor, status, computed_at
         FROM budget_period WHERE id = ?1;",
        params![target_period.id],
        |r| {
            Ok(RawBudgetPeriod {
                id: r.get(0)?,
                budget_id: r.get(1)?,
                period_start: r.get(2)?,
                period_end: r.get(3)?,
                base_amount_minor: r.get(4)?,
                rollover_in_minor: r.get(5)?,
                spent_minor: r.get(6)?,
                rollover_out_minor: r.get(7)?,
                status: r.get(8)?,
                computed_at: r.get(9)?,
            })
        },
    )?;

    Ok(format_budget_period_row(
        &closed_row,
        closed_row.spent_minor,
        minor_unit,
        warn_at,
        alert_at,
    ))
}

/// Overview across active budgets for a single reporting currency (eliminates Defect #4 mixed-currency
/// aggregation and N+1 period queries).
pub fn get_budget_overview(
    conn: &mut Connection,
    currency: Option<&str>,
) -> AppResult<BudgetOverview> {
    let ws = get_workspace_context(conn)?;
    let target_currency = currency
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let minor_unit = get_currency_minor_unit(conn, &target_currency)?;

    let all_active = list_budgets(conn, false)?;
    let matching: Vec<BudgetRecord> = all_active
        .into_iter()
        .filter(|b| b.currency == target_currency)
        .collect();

    let mut total_budgeted_minor: i64 = 0;
    let mut total_spent_minor: i64 = 0;
    let mut items = Vec::with_capacity(matching.len());

    for b in matching {
        let (total_avail, spent, remaining, pct, health) = if let Some(cp) = b.current_period {
            (
                cp.total_available_minor,
                cp.spent_minor,
                cp.remaining_minor,
                cp.spent_percentage,
                cp.health_status,
            )
        } else {
            (
                b.base_amount_minor,
                0,
                b.base_amount_minor,
                0.0,
                "on_track".to_string(),
            )
        };

        total_budgeted_minor = total_budgeted_minor.saturating_add(total_avail);
        total_spent_minor = total_spent_minor.saturating_add(spent);

        items.push(BudgetOverviewItem {
            id: b.id,
            name: b.name,
            category: b.category,
            currency: target_currency.clone(),
            spent: format_money(spent, minor_unit),
            spent_minor: spent,
            total_available: format_money(total_avail, minor_unit),
            total_available_minor: total_avail,
            remaining: format_money(remaining, minor_unit),
            remaining_minor: remaining,
            spent_percentage: pct,
            health_status: health,
            is_flexible: b.is_flexible,
        });
    }

    let total_remaining_minor = total_budgeted_minor.saturating_sub(total_spent_minor);

    Ok(BudgetOverview {
        currency: target_currency,
        total_budgeted_minor,
        total_budgeted: format_money(total_budgeted_minor, minor_unit),
        total_spent_minor,
        total_spent: format_money(total_spent_minor, minor_unit),
        total_remaining_minor,
        total_remaining: format_money(total_remaining_minor, minor_unit),
        budgets: items,
    })
}

/// Expose `month_end` usage helper for analytics/reports.
pub fn current_month_end_for(date: NaiveDate) -> AppResult<NaiveDate> {
    month_end(date.year(), date.month())
}
