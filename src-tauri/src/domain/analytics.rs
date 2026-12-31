use std::collections::{BTreeMap, HashMap};

use chrono::{Datelike, Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::domain::budgets::compute_category_spent_minor;
use crate::domain::currency::{get_currency_minor_unit, get_exchange_rate};
use crate::domain::ledger::postings_balance;
use crate::domain::money::{convert_money, format_money, parse_money};
use crate::domain::periods::{month_end, resolve_period, PeriodKind};
use crate::domain::settings::{get_currency_symbol, get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecurringObligationRecord {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub amount_minor: i64,
    pub amount: String,
    pub currency_code: String,
    pub account: Option<String>,
    pub category: Option<String>,
    pub cadence: String,
    pub next_due_date: String,
    pub is_reserved: bool,
    pub auto_post: bool,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateRecurringObligationInput {
    pub name: String,
    pub kind: Option<String>,
    pub amount: String,
    pub currency_code: String,
    pub account: Option<String>,
    pub category: Option<String>,
    pub cadence: Option<String>,
    pub next_due_date: String,
    pub is_reserved: Option<bool>,
    pub auto_post: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateRecurringObligationInput {
    pub name: Option<String>,
    pub kind: Option<String>,
    pub amount: Option<String>,
    pub account: Option<Option<String>>,
    pub category: Option<Option<String>>,
    pub cadence: Option<String>,
    pub next_due_date: Option<String>,
    pub is_reserved: Option<bool>,
    pub auto_post: Option<bool>,
    pub is_active: Option<bool>,
    pub notes: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthRateUsed {
    pub pair: String,
    pub rate: String,
    pub date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthChange {
    pub amount: String,
    pub since: String,
    pub direction: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthBreakdownItem {
    pub account_id: Option<String>,
    pub liability_id: Option<String>,
    pub name: String,
    pub kind: String,
    pub currency: String,
    pub native_amount: String,
    pub amount: String,
    pub outstanding: Option<String>,
    pub converted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthBreakdown {
    pub assets: Vec<NetWorthBreakdownItem>,
    pub liabilities: Vec<NetWorthBreakdownItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthResponse {
    pub as_of: String,
    pub currency: String,
    pub assets: String,
    pub assets_minor: i64,
    pub liabilities: String,
    pub liabilities_minor: i64,
    pub net_worth: String,
    pub net_worth_minor: i64,
    pub change: Option<NetWorthChange>,
    pub breakdown: NetWorthBreakdown,
    pub fx_effect: String,
    pub fx_effect_minor: i64,
    pub rate_policy: String,
    pub rates_used: Vec<NetWorthRateUsed>,
    pub ledger_seq: i64,
    pub computed_from: String,
    pub conversion_unavailable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthHistoryPoint {
    pub date: String,
    pub assets: String,
    pub liabilities: String,
    pub net_worth: String,
    pub stale: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthHistoryTableRow {
    pub date: String,
    pub assets: String,
    pub liabilities: String,
    pub net_worth: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetWorthHistoryResponse {
    pub currency: String,
    pub from: String,
    pub to: String,
    pub granularity: String,
    pub series: Vec<NetWorthHistoryPoint>,
    pub table: Vec<NetWorthHistoryTableRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafeToSpendHorizon {
    pub start: String,
    pub end: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafeToSpendComponents {
    pub spendable_balance: String,
    pub pending_outflows: String,
    pub reserved_bills: String,
    pub planned_savings: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafeToSpendAccount {
    pub id: String,
    pub name: String,
    pub included: bool,
    pub balance: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafeToSpendExcludedAccount {
    pub id: String,
    pub name: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafeToSpendResponse {
    pub currency: String,
    pub display: String,
    pub raw: String,
    pub display_minor: i64,
    pub raw_minor: i64,
    pub is_negative: bool,
    pub horizon: SafeToSpendHorizon,
    pub components: SafeToSpendComponents,
    pub accounts: Vec<SafeToSpendAccount>,
    pub excluded_accounts: Vec<SafeToSpendExcludedAccount>,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyAllowanceBudgetItem {
    pub id: String,
    pub name: String,
    pub remaining: String,
    pub flexible: Option<bool>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyAllowancePeriodInfo {
    pub start: String,
    pub end: String,
    pub timezone: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyAllowanceResponse {
    pub currency: String,
    pub period: DailyAllowancePeriodInfo,
    pub remaining_days: i64,
    pub flexible_remaining: String,
    pub allowance: String,
    pub allowance_minor: i64,
    pub state: String,
    pub explanation: String,
    pub budgets: Vec<DailyAllowanceBudgetItem>,
    pub excluded: Vec<DailyAllowanceBudgetItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergencyFundStatus {
    pub target_months: i64,
    pub designated_account_id: Option<String>,
    pub designated_account_name: Option<String>,
    pub designated_goal_id: Option<String>,
    pub designated_goal_name: Option<String>,
    pub is_override: bool,
    pub monthly_essential_expense: String,
    pub monthly_essential_expense_minor: i64,
    pub computed_monthly_expense: String,
    pub computed_monthly_expense_minor: i64,
    pub override_monthly_expense: Option<String>,
    pub target_amount: String,
    pub target_amount_minor: i64,
    pub current_savings: String,
    pub current_savings_minor: i64,
    pub remaining_target: String,
    pub remaining_target_minor: i64,
    pub progress_percent: f64,
    pub currency: String,
    pub has_earmark_conflict: bool,
    pub conflict_details: Option<String>,
    pub lookback_days: i64,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateEmergencyFundConfigInput {
    pub target_months: Option<i64>,
    pub designated_account_id: Option<Option<String>>,
    pub designated_goal_id: Option<Option<String>>,
    pub monthly_expense_override: Option<Option<String>>,
    pub clear_override: Option<bool>,
    pub currency_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergencyFundProjection {
    pub target_amount_minor: i64,
    pub current_savings_minor: i64,
    pub remaining_target_minor: i64,
    pub monthly_contribution_minor: i64,
    pub currency: String,
    pub months_to_target: Option<i64>,
    pub days_to_target: Option<i64>,
    pub projected_completion_date: Option<String>,
}

// ----------------------------------------------------------------------------
// Recurring Obligations CRUD (Fixes Defect #20)
// ----------------------------------------------------------------------------

fn load_obligation(conn: &Connection, id: &str) -> AppResult<RecurringObligationRecord> {
    let row = conn
        .query_row(
            "SELECT id, name, kind, amount_minor, currency_code, account_id, category_id,
                    cadence, next_due_date, is_reserved, auto_post, is_active, notes,
                    created_at, updated_at
             FROM recurring_obligation WHERE id = ?1;",
            params![id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, Option<String>>(5)?,
                    r.get::<_, Option<String>>(6)?,
                    r.get::<_, String>(7)?,
                    r.get::<_, String>(8)?,
                    r.get::<_, i64>(9)? != 0,
                    r.get::<_, i64>(10)? != 0,
                    r.get::<_, i64>(11)? != 0,
                    r.get::<_, Option<String>>(12)?,
                    r.get::<_, String>(13)?,
                    r.get::<_, String>(14)?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Recurring obligation '{id}' not found")))?;

    let minor_unit = get_currency_minor_unit(conn, &row.4)?;
    Ok(RecurringObligationRecord {
        id: row.0,
        name: row.1,
        kind: row.2,
        amount_minor: row.3,
        amount: format_money(row.3, minor_unit),
        currency_code: row.4,
        account: row.5,
        category: row.6,
        cadence: row.7,
        next_due_date: row.8,
        is_reserved: row.9,
        auto_post: row.10,
        is_active: row.11,
        notes: row.12,
        created_at: row.13,
        updated_at: row.14,
    })
}

pub fn list_recurring_obligations(
    conn: &Connection,
    include_inactive: bool,
) -> AppResult<Vec<RecurringObligationRecord>> {
    let sql = if include_inactive {
        "SELECT id, currency_code, name, kind, amount_minor, account_id, category_id,
                cadence, next_due_date, is_reserved, auto_post, is_active, notes,
                created_at, updated_at
         FROM recurring_obligation
         ORDER BY is_active DESC, next_due_date ASC, name ASC;"
    } else {
        "SELECT id, currency_code, name, kind, amount_minor, account_id, category_id,
                cadence, next_due_date, is_reserved, auto_post, is_active, notes,
                created_at, updated_at
         FROM recurring_obligation
         WHERE is_active = 1
         ORDER BY next_due_date ASC, name ASC;"
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, i64>(4)?,
                r.get::<_, Option<String>>(5)?,
                r.get::<_, Option<String>>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, String>(8)?,
                r.get::<_, i64>(9)? != 0,
                r.get::<_, i64>(10)? != 0,
                r.get::<_, i64>(11)? != 0,
                r.get::<_, Option<String>>(12)?,
                r.get::<_, String>(13)?,
                r.get::<_, String>(14)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let mut minor_cache: HashMap<String, u8> = HashMap::new();
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        let minor_unit = if let Some(&m) = minor_cache.get(&row.1) {
            m
        } else {
            let m = get_currency_minor_unit(conn, &row.1)?;
            minor_cache.insert(row.1.clone(), m);
            m
        };
        out.push(RecurringObligationRecord {
            id: row.0,
            name: row.2,
            kind: row.3,
            amount_minor: row.4,
            amount: format_money(row.4, minor_unit),
            currency_code: row.1,
            account: row.5,
            category: row.6,
            cadence: row.7,
            next_due_date: row.8,
            is_reserved: row.9,
            auto_post: row.10,
            is_active: row.11,
            notes: row.12,
            created_at: row.13,
            updated_at: row.14,
        });
    }
    Ok(out)
}

pub fn create_recurring_obligation(
    conn: &mut Connection,
    input: CreateRecurringObligationInput,
) -> AppResult<RecurringObligationRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field("name", "Name cannot be empty"));
    }
    let kind = input.kind.unwrap_or_else(|| "bill".to_string());
    if !matches!(
        kind.as_str(),
        "bill" | "subscription" | "reserved" | "savings_plan"
    ) {
        return Err(AppError::validation_field(
            "kind",
            "Invalid obligation kind",
        ));
    }
    let cadence = input.cadence.unwrap_or_else(|| "monthly".to_string());
    if !matches!(
        cadence.as_str(),
        "weekly" | "monthly" | "quarterly" | "yearly" | "one_off"
    ) {
        return Err(AppError::validation_field("cadence", "Invalid cadence"));
    }
    let currency = input.currency_code.trim().to_ascii_uppercase();
    let minor_unit = get_currency_minor_unit(conn, &currency)?;
    let amt = parse_money(&input.amount, &currency, minor_unit)?;
    if amt.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "amount",
            "Obligation amount must be positive",
        ));
    }
    let due = NaiveDate::parse_from_str(input.next_due_date.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("next_due_date", "Expected YYYY-MM-DD"))?;

    if let Some(ref acct_id) = input.account {
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM account WHERE id = ?1 AND is_archived = 0);",
            params![acct_id],
            |r| r.get(0),
        )?;
        if !exists {
            return Err(AppError::NotFound("Account not found or archived".into()));
        }
    }
    if let Some(ref cat_id) = input.category {
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM category WHERE id = ?1 AND is_archived = 0);",
            params![cat_id],
            |r| r.get(0),
        )?;
        if !exists {
            return Err(AppError::NotFound("Category not found or archived".into()));
        }
    }

    // Default `is_reserved`: false for `savings_plan` to keep data clean, true for bills/subs.
    let default_reserved = kind != "savings_plan";
    let is_reserved = input.is_reserved.unwrap_or(default_reserved);
    let auto_post = input.auto_post.unwrap_or(false);

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO recurring_obligation (
            id, name, kind, amount_minor, currency_code, account_id, category_id,
            cadence, next_due_date, is_reserved, auto_post, is_active, notes,
            created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1, ?12, ?13, ?13);",
        params![
            id,
            name,
            kind,
            amt.amount_minor,
            currency,
            input.account,
            input.category,
            cadence,
            due.format("%Y-%m-%d").to_string(),
            i64::from(is_reserved),
            i64::from(auto_post),
            input.notes,
            now
        ],
    )?;

    load_obligation(conn, &id)
}

pub fn update_recurring_obligation(
    conn: &mut Connection,
    id: &str,
    input: UpdateRecurringObligationInput,
) -> AppResult<RecurringObligationRecord> {
    let existing = load_obligation(conn, id)?;
    let minor_unit = get_currency_minor_unit(conn, &existing.currency_code)?;

    let name = match input.name {
        Some(n) => {
            let t = n.trim();
            if t.is_empty() {
                return Err(AppError::validation_field("name", "Name cannot be empty"));
            }
            t.to_string()
        }
        None => existing.name,
    };
    let kind = match input.kind {
        Some(k) => {
            if !matches!(
                k.as_str(),
                "bill" | "subscription" | "reserved" | "savings_plan"
            ) {
                return Err(AppError::validation_field("kind", "Invalid kind"));
            }
            k
        }
        None => existing.kind,
    };
    let amount_minor = match input.amount {
        Some(a) => {
            let m = parse_money(&a, &existing.currency_code, minor_unit)?;
            if m.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "amount",
                    "Amount must be positive",
                ));
            }
            m.amount_minor
        }
        None => existing.amount_minor,
    };
    let account = match input.account {
        Some(opt) => {
            if let Some(ref aid) = opt {
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM account WHERE id = ?1);",
                    params![aid],
                    |r| r.get(0),
                )?;
                if !exists {
                    return Err(AppError::NotFound("Account not found".into()));
                }
            }
            opt
        }
        None => existing.account,
    };
    let category = match input.category {
        Some(opt) => {
            if let Some(ref cid) = opt {
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM category WHERE id = ?1);",
                    params![cid],
                    |r| r.get(0),
                )?;
                if !exists {
                    return Err(AppError::NotFound("Category not found".into()));
                }
            }
            opt
        }
        None => existing.category,
    };
    let cadence = match input.cadence {
        Some(c) => {
            if !matches!(
                c.as_str(),
                "weekly" | "monthly" | "quarterly" | "yearly" | "one_off"
            ) {
                return Err(AppError::validation_field("cadence", "Invalid cadence"));
            }
            c
        }
        None => existing.cadence,
    };
    let next_due_date = match input.next_due_date {
        Some(d) => NaiveDate::parse_from_str(d.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("next_due_date", "Expected YYYY-MM-DD"))?
            .format("%Y-%m-%d")
            .to_string(),
        None => existing.next_due_date,
    };
    let is_reserved = input.is_reserved.unwrap_or(existing.is_reserved);
    let auto_post = input.auto_post.unwrap_or(existing.auto_post);
    let is_active = input.is_active.unwrap_or(existing.is_active);
    let notes = input.notes.unwrap_or(existing.notes);
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE recurring_obligation
         SET name = ?1, kind = ?2, amount_minor = ?3, account_id = ?4, category_id = ?5,
             cadence = ?6, next_due_date = ?7, is_reserved = ?8, auto_post = ?9,
             is_active = ?10, notes = ?11, updated_at = ?12
         WHERE id = ?13;",
        params![
            name,
            kind,
            amount_minor,
            account,
            category,
            cadence,
            next_due_date,
            i64::from(is_reserved),
            i64::from(auto_post),
            i64::from(is_active),
            notes,
            now,
            id
        ],
    )?;

    load_obligation(conn, id)
}

pub fn delete_recurring_obligation(conn: &mut Connection, id: &str) -> AppResult<()> {
    let affected = conn.execute(
        "DELETE FROM recurring_obligation WHERE id = ?1;",
        params![id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!(
            "Recurring obligation '{id}' not found"
        )));
    }
    Ok(())
}

// ----------------------------------------------------------------------------
// FX Conversion Helpers (NEVER 1:1 silent fallback)
// ----------------------------------------------------------------------------

pub(crate) fn convert_amount_with_rates(
    conn: &Connection,
    amount_minor: i64,
    from_currency: &str,
    to_currency: &str,
    as_of: NaiveDate,
    rates_map: &mut BTreeMap<(String, String), (String, String)>,
) -> AppResult<Option<i64>> {
    if from_currency == to_currency {
        return Ok(Some(amount_minor));
    }
    if amount_minor == 0 {
        return Ok(Some(0));
    }
    let from_mu = get_currency_minor_unit(conn, from_currency)?;
    let to_mu = get_currency_minor_unit(conn, to_currency)?;
    match get_exchange_rate(conn, from_currency, to_currency, as_of)? {
        Some((rate, eff_date)) => {
            rates_map.insert(
                (from_currency.to_string(), to_currency.to_string()),
                (
                    rate.normalize().to_string(),
                    eff_date.format("%Y-%m-%d").to_string(),
                ),
            );
            Ok(Some(convert_money(amount_minor, from_mu, rate, to_mu)?))
        }
        None => Ok(None),
    }
}

fn compute_rate_set_hash(rates_map: &BTreeMap<(String, String), (String, String)>) -> String {
    let mut hasher = Sha256::new();
    for ((base, quote), (rate, date)) in rates_map {
        hasher.update(format!("{base}/{quote}={rate}@{date};").as_bytes());
    }
    hex::encode(hasher.finalize())
}

// ----------------------------------------------------------------------------
// Net Worth & Snapshots (Fixes Defects #6, #9, #15)
// ----------------------------------------------------------------------------

struct NetWorthComputed {
    assets_minor: i64,
    liabilities_minor: i64,
    breakdown: NetWorthBreakdown,
    rates_used: Vec<NetWorthRateUsed>,
    rate_hash: String,
    conversion_unavailable: bool,
    fx_effect_minor: i64,
}

fn compute_net_worth_snapshot_data(
    conn: &Connection,
    target_currency: &str,
    as_of: NaiveDate,
) -> AppResult<NetWorthComputed> {
    let target_mu = get_currency_minor_unit(conn, target_currency)?;
    let mut rates_map: BTreeMap<(String, String), (String, String)> = BTreeMap::new();
    let mut conversion_unavailable = false;

    // 1. All active accounts and their ledger balances as_of.
    let mut acct_stmt = conn.prepare(
        "SELECT a.id, a.name, a.currency_code, a.nature, la.id
         FROM account a
         LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
         WHERE a.is_archived = 0
         ORDER BY a.display_order ASC, a.name ASC;",
    )?;
    let accts = acct_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<String>>(4)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(acct_stmt);

    let mut assets_items = Vec::new();
    let mut liabilities_items = Vec::new();
    let mut assets_minor: i64 = 0;
    let mut liabilities_minor: i64 = 0;
    let mut non_target_native_balances: Vec<(String, i64, bool)> = Vec::new(); // (curr, native_signed_delta_to_nw, is_asset_side)

    for (acct_id, name, curr, nature, la_opt) in accts {
        let native_mu = get_currency_minor_unit(conn, &curr)?;
        let raw_bal = match la_opt {
            Some(la_id) => postings_balance(conn, &la_id, Some(as_of))?,
            None => 0,
        };

        if nature == "liability" {
            // Liability accounts hold negative credit balances; positive liability = -raw_bal.
            let owed_native = (-raw_bal).max(0);
            if owed_native == 0 {
                continue;
            }
            let converted_opt = convert_amount_with_rates(
                conn,
                owed_native,
                &curr,
                target_currency,
                as_of,
                &mut rates_map,
            )?;
            let converted = converted_opt.is_some();
            if let Some(conv) = converted_opt {
                liabilities_minor = liabilities_minor.saturating_add(conv);
                if curr != target_currency {
                    non_target_native_balances.push((curr.clone(), -owed_native, false));
                }
            } else {
                conversion_unavailable = true;
            }
            liabilities_items.push(NetWorthBreakdownItem {
                account_id: Some(acct_id),
                liability_id: None,
                name,
                kind: "liability".to_string(),
                currency: curr,
                native_amount: format_money(owed_native, native_mu),
                amount: converted_opt
                    .map(|v| format_money(v, target_mu))
                    .unwrap_or_else(|| "N/A".to_string()),
                outstanding: Some(format_money(owed_native, native_mu)),
                converted,
            });
        } else {
            if raw_bal >= 0 {
                let converted_opt = convert_amount_with_rates(
                    conn,
                    raw_bal,
                    &curr,
                    target_currency,
                    as_of,
                    &mut rates_map,
                )?;
                let converted = converted_opt.is_some();
                if let Some(conv) = converted_opt {
                    assets_minor = assets_minor.saturating_add(conv);
                    if curr != target_currency && raw_bal != 0 {
                        non_target_native_balances.push((curr.clone(), raw_bal, true));
                    }
                } else if raw_bal != 0 {
                    conversion_unavailable = true;
                }
                assets_items.push(NetWorthBreakdownItem {
                    account_id: Some(acct_id),
                    liability_id: None,
                    name,
                    kind: "asset".to_string(),
                    currency: curr,
                    native_amount: format_money(raw_bal, native_mu),
                    amount: converted_opt
                        .map(|v| format_money(v, target_mu))
                        .unwrap_or_else(|| "N/A".to_string()),
                    outstanding: None,
                    converted,
                });
            } else {
                // Overdrawn asset account contributes to liabilities so SQLite CHECK (assets>=0, liab>=0) holds.
                let overdrawn = -raw_bal;
                let converted_opt = convert_amount_with_rates(
                    conn,
                    overdrawn,
                    &curr,
                    target_currency,
                    as_of,
                    &mut rates_map,
                )?;
                let converted = converted_opt.is_some();
                if let Some(conv) = converted_opt {
                    liabilities_minor = liabilities_minor.saturating_add(conv);
                    if curr != target_currency {
                        non_target_native_balances.push((curr.clone(), -overdrawn, false));
                    }
                } else {
                    conversion_unavailable = true;
                }
                liabilities_items.push(NetWorthBreakdownItem {
                    account_id: Some(acct_id),
                    liability_id: None,
                    name: format!("{name} (Overdraft)"),
                    kind: "liability".to_string(),
                    currency: curr,
                    native_amount: format_money(overdrawn, native_mu),
                    amount: converted_opt
                        .map(|v| format_money(v, target_mu))
                        .unwrap_or_else(|| "N/A".to_string()),
                    outstanding: Some(format_money(overdrawn, native_mu)),
                    converted,
                });
            }
        }
    }

    // 2. Tracked Liabilities not already linked to an existing credit card account balance.
    let mut liab_stmt = conn.prepare(
        "SELECT l.id, l.name, l.currency_code, l.ledger_account_id
         FROM liability l
         LEFT JOIN account a ON a.id = l.linked_account_id
         WHERE l.is_archived = 0
           AND l.status <> 'paid_off'
           AND (l.linked_account_id IS NULL OR a.nature <> 'liability' OR a.is_archived = 1)
         ORDER BY l.name ASC;",
    )?;
    let liabs = liab_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(liab_stmt);

    for (liab_id, name, curr, la_id) in liabs {
        let native_mu = get_currency_minor_unit(conn, &curr)?;
        let raw_bal = postings_balance(conn, &la_id, Some(as_of))?;
        let owed = (-raw_bal).max(0);
        if owed == 0 {
            continue;
        }
        let converted_opt =
            convert_amount_with_rates(conn, owed, &curr, target_currency, as_of, &mut rates_map)?;
        let converted = converted_opt.is_some();
        if let Some(conv) = converted_opt {
            liabilities_minor = liabilities_minor.saturating_add(conv);
            if curr != target_currency {
                non_target_native_balances.push((curr.clone(), -owed, false));
            }
        } else {
            conversion_unavailable = true;
        }
        liabilities_items.push(NetWorthBreakdownItem {
            account_id: None,
            liability_id: Some(liab_id),
            name,
            kind: "liability".to_string(),
            currency: curr,
            native_amount: format_money(owed, native_mu),
            amount: converted_opt
                .map(|v| format_money(v, target_mu))
                .unwrap_or_else(|| "N/A".to_string()),
            outstanding: Some(format_money(owed, native_mu)),
            converted,
        });
    }

    // 3. Compute FX Effect vs earliest previous snapshot (or prior rate) for non-target currencies.
    let mut fx_effect_minor: i64 = 0;
    let as_of_str = as_of.format("%Y-%m-%d").to_string();
    let prev_date_str: Option<String> = conn
        .query_row(
            "SELECT as_of_date
             FROM net_worth_snapshot
             WHERE reporting_currency_code = ?1 AND as_of_date < ?2
             ORDER BY as_of_date DESC LIMIT 1;",
            params![target_currency, as_of_str],
            |r| r.get(0),
        )
        .optional()?;

    if let Some(prev_s) = prev_date_str {
        if let Ok(prev_date) = NaiveDate::parse_from_str(&prev_s, "%Y-%m-%d") {
            for (curr, signed_native, _) in &non_target_native_balances {
                let native_mu = get_currency_minor_unit(conn, curr)?;
                if let (Some((curr_rate, _)), Some((prev_rate, _))) = (
                    get_exchange_rate(conn, curr, target_currency, as_of)?,
                    get_exchange_rate(conn, curr, target_currency, prev_date)?,
                ) {
                    let now_val = convert_money(*signed_native, native_mu, curr_rate, target_mu)?;
                    let old_val = convert_money(*signed_native, native_mu, prev_rate, target_mu)?;
                    fx_effect_minor = fx_effect_minor.saturating_add(now_val - old_val);
                }
            }
        }
    }

    let rates_used: Vec<NetWorthRateUsed> = rates_map
        .iter()
        .map(|((b, q), (rate, date))| NetWorthRateUsed {
            pair: format!("{b}/{q}"),
            rate: rate.clone(),
            date: date.clone(),
        })
        .collect();
    let rate_hash = compute_rate_set_hash(&rates_map);

    Ok(NetWorthComputed {
        assets_minor,
        liabilities_minor,
        breakdown: NetWorthBreakdown {
            assets: assets_items,
            liabilities: liabilities_items,
        },
        rates_used,
        rate_hash,
        conversion_unavailable,
        fx_effect_minor,
    })
}

pub fn get_net_worth(
    conn: &mut Connection,
    currency: Option<&str>,
    as_of: Option<&str>,
) -> AppResult<NetWorthResponse> {
    let ws = get_workspace_context(conn)?;
    let target_currency = currency
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let target_mu = get_currency_minor_unit(conn, &target_currency)?;
    let today = today_in_timezone(&ws.timezone)?;
    let as_of_date = match as_of {
        Some(s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("as_of", "Expected YYYY-MM-DD"))?,
        _ => today,
    };
    let as_of_str = as_of_date.format("%Y-%m-%d").to_string();

    // Fast path: check snapshot cache validity (both `ledger_seq` AND FX `rate_set_hash`)
    // BEFORE scanning ledger postings when `ledger_seq` matches.
    let cached: Option<(String, i64, i64, i64, i64, i64, String)> = conn
        .query_row(
            "SELECT rate_set_hash, ledger_seq, assets_minor, liabilities_minor, net_worth_minor, fx_effect_minor, breakdown
             FROM net_worth_snapshot
             WHERE as_of_date = ?1 AND reporting_currency_code = ?2;",
            params![as_of_str, target_currency],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                ))
            },
        )
        .optional()?;

    if let Some((
        ref cached_hash,
        cached_seq,
        cached_assets,
        cached_liab,
        cached_nw,
        cached_fx,
        ref cached_bd_json,
    )) = cached
    {
        if cached_seq == ws.ledger_seq {
            let mut curr_stmt = conn.prepare(
                "SELECT DISTINCT currency_code FROM account WHERE is_archived = 0
                 UNION
                 SELECT DISTINCT currency_code FROM liability WHERE is_archived = 0 AND status <> 'paid_off';",
            )?;
            let currencies = curr_stmt
                .query_map([], |r| r.get::<_, String>(0))?
                .collect::<Result<Vec<_>, _>>()?;
            drop(curr_stmt);

            let mut quick_rates: BTreeMap<(String, String), (String, String)> = BTreeMap::new();
            let mut missing_rate = false;
            for curr in currencies {
                if curr == target_currency {
                    continue;
                }
                match get_exchange_rate(conn, &curr, &target_currency, as_of_date)? {
                    Some((rate, eff_date)) => {
                        quick_rates.insert(
                            (curr, target_currency.clone()),
                            (
                                rate.normalize().to_string(),
                                eff_date.format("%Y-%m-%d").to_string(),
                            ),
                        );
                    }
                    None => {
                        missing_rate = true;
                        break;
                    }
                }
            }

            if !missing_rate && &compute_rate_set_hash(&quick_rates) == cached_hash {
                if let Ok(breakdown) = serde_json::from_str::<NetWorthBreakdown>(cached_bd_json) {
                    let prev_snap: Option<(i64, String)> = conn
                        .query_row(
                            "SELECT net_worth_minor, as_of_date
                             FROM net_worth_snapshot
                             WHERE reporting_currency_code = ?1 AND as_of_date < ?2
                             ORDER BY as_of_date DESC LIMIT 1;",
                            params![target_currency, as_of_str],
                            |r| Ok((r.get(0)?, r.get(1)?)),
                        )
                        .optional()?;
                    let change = prev_snap.map(|(prev_nw, prev_date)| {
                        let diff = cached_nw - prev_nw;
                        let direction = if diff > 0 {
                            "up"
                        } else if diff < 0 {
                            "down"
                        } else {
                            "flat"
                        };
                        NetWorthChange {
                            amount: format_money(diff, target_mu),
                            since: prev_date,
                            direction: direction.to_string(),
                        }
                    });
                    let rates_used: Vec<NetWorthRateUsed> = quick_rates
                        .iter()
                        .map(|((b, q), (rate, date))| NetWorthRateUsed {
                            pair: format!("{b}/{q}"),
                            rate: rate.clone(),
                            date: date.clone(),
                        })
                        .collect();

                    return Ok(NetWorthResponse {
                        as_of: as_of_str,
                        currency: target_currency,
                        assets: format_money(cached_assets, target_mu),
                        assets_minor: cached_assets,
                        liabilities: format_money(cached_liab, target_mu),
                        liabilities_minor: cached_liab,
                        net_worth: format_money(cached_nw, target_mu),
                        net_worth_minor: cached_nw,
                        change,
                        breakdown,
                        fx_effect: format_money(cached_fx, target_mu),
                        fx_effect_minor: cached_fx,
                        rate_policy: "period_end".to_string(),
                        rates_used,
                        ledger_seq: ws.ledger_seq,
                        computed_from: "snapshot".to_string(),
                        conversion_unavailable: false,
                    });
                }
            }
        }
    }

    let NetWorthComputed {
        assets_minor,
        liabilities_minor,
        breakdown,
        rates_used,
        rate_hash,
        conversion_unavailable,
        fx_effect_minor,
    } = compute_net_worth_snapshot_data(conn, &target_currency, as_of_date)?;
    let net_worth_minor = assets_minor - liabilities_minor;

    let computed_from = match cached {
        Some((cached_hash, cached_seq, _, _, _, _, _))
            if cached_hash == rate_hash
                && cached_seq == ws.ledger_seq
                && !conversion_unavailable =>
        {
            "snapshot".to_string()
        }
        _ => {
            let breakdown_json = serde_json::to_string(&breakdown)
                .map_err(|e| AppError::Internal(format!("Serialize net_worth breakdown: {e}")))?;
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO net_worth_snapshot (
                    id, as_of_date, reporting_currency_code, assets_minor, liabilities_minor,
                    net_worth_minor, fx_effect_minor, breakdown, rate_policy, rate_set_hash,
                    ledger_seq, computed_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'period_end', ?9, ?10, ?11)
                 ON CONFLICT(as_of_date, reporting_currency_code) DO UPDATE SET
                    assets_minor = excluded.assets_minor,
                    liabilities_minor = excluded.liabilities_minor,
                    net_worth_minor = excluded.net_worth_minor,
                    fx_effect_minor = excluded.fx_effect_minor,
                    breakdown = excluded.breakdown,
                    rate_set_hash = excluded.rate_set_hash,
                    ledger_seq = excluded.ledger_seq,
                    computed_at = excluded.computed_at;",
                params![
                    uuid::Uuid::new_v4().to_string(),
                    as_of_str,
                    target_currency,
                    assets_minor,
                    liabilities_minor,
                    net_worth_minor,
                    fx_effect_minor,
                    breakdown_json,
                    rate_hash,
                    ws.ledger_seq,
                    now
                ],
            )?;
            "ledger".to_string()
        }
    };

    // Compare against latest earlier snapshot for `change`.
    let prev_snap: Option<(i64, String)> = conn
        .query_row(
            "SELECT net_worth_minor, as_of_date
             FROM net_worth_snapshot
             WHERE reporting_currency_code = ?1 AND as_of_date < ?2
             ORDER BY as_of_date DESC LIMIT 1;",
            params![target_currency, as_of_str],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let change = prev_snap.map(|(prev_nw, prev_date)| {
        let diff = net_worth_minor - prev_nw;
        let direction = if diff > 0 {
            "up"
        } else if diff < 0 {
            "down"
        } else {
            "flat"
        };
        NetWorthChange {
            amount: format_money(diff, target_mu),
            since: prev_date,
            direction: direction.to_string(),
        }
    });

    Ok(NetWorthResponse {
        as_of: as_of_str,
        currency: target_currency,
        assets: format_money(assets_minor, target_mu),
        assets_minor,
        liabilities: format_money(liabilities_minor, target_mu),
        liabilities_minor,
        net_worth: format_money(net_worth_minor, target_mu),
        net_worth_minor,
        change,
        breakdown,
        fx_effect: format_money(fx_effect_minor, target_mu),
        fx_effect_minor,
        rate_policy: "period_end".to_string(),
        rates_used,
        ledger_seq: ws.ledger_seq,
        computed_from,
        conversion_unavailable,
    })
}

pub fn get_net_worth_history(
    conn: &Connection,
    currency: Option<&str>,
    from: Option<&str>,
    to: Option<&str>,
    granularity: Option<&str>,
) -> AppResult<NetWorthHistoryResponse> {
    let ws = get_workspace_context(conn)?;
    let target_currency = currency
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let target_mu = get_currency_minor_unit(conn, &target_currency)?;
    let today = today_in_timezone(&ws.timezone)?;

    let to_date = match to {
        Some(s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("to", "Expected YYYY-MM-DD"))?,
        _ => today,
    };
    let from_date = match from {
        Some(s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("from", "Expected YYYY-MM-DD"))?,
        _ => to_date - Duration::days(180),
    };
    if to_date < from_date {
        return Err(AppError::validation_field("to", "'to' must be >= 'from'"));
    }

    let gran = granularity.unwrap_or("month");
    if !matches!(gran, "day" | "week" | "month") {
        return Err(AppError::validation_field(
            "granularity",
            "Granularity must be 'day', 'week', or 'month'",
        ));
    }

    let mut dates = Vec::new();
    let mut cursor = from_date;
    let max_points = 400usize;
    while cursor <= to_date && dates.len() < max_points {
        let point_date = match gran {
            "month" => {
                let mend = month_end(cursor.year(), cursor.month())?;
                mend.min(to_date)
            }
            _ => cursor,
        };
        if dates.last().copied() != Some(point_date) {
            dates.push(point_date);
        }
        cursor = match gran {
            "day" => cursor + Duration::days(1),
            "week" => cursor + Duration::days(7),
            _ => {
                let mend = month_end(cursor.year(), cursor.month())?;
                mend + Duration::days(1)
            }
        };
    }
    if dates.last().copied() != Some(to_date) && dates.len() < max_points {
        dates.push(to_date);
    }

    let mut series = Vec::with_capacity(dates.len());
    let mut table = Vec::with_capacity(dates.len());

    for d in dates {
        let computed = compute_net_worth_snapshot_data(conn, &target_currency, d)?;
        let a_minor = computed.assets_minor;
        let l_minor = computed.liabilities_minor;
        let stale = computed.conversion_unavailable;
        let nw_minor = a_minor - l_minor;
        let ds = d.format("%Y-%m-%d").to_string();
        let assets = format_money(a_minor, target_mu);
        let liabilities = format_money(l_minor, target_mu);
        let net_worth = format_money(nw_minor, target_mu);
        series.push(NetWorthHistoryPoint {
            date: ds.clone(),
            assets: assets.clone(),
            liabilities: liabilities.clone(),
            net_worth: net_worth.clone(),
            stale,
        });
        table.push(NetWorthHistoryTableRow {
            date: ds,
            assets,
            liabilities,
            net_worth,
        });
    }

    Ok(NetWorthHistoryResponse {
        currency: target_currency,
        from: from_date.format("%Y-%m-%d").to_string(),
        to: to_date.format("%Y-%m-%d").to_string(),
        granularity: gran.to_string(),
        series,
        table,
    })
}

// ----------------------------------------------------------------------------
// Safe-to-Spend (Fixes Defect #7: no savings_plan double-count, no archived pending leak, as_of balance)
// ----------------------------------------------------------------------------

pub fn get_safe_to_spend(
    conn: &Connection,
    currency: Option<&str>,
    horizon_days: Option<i64>,
) -> AppResult<SafeToSpendResponse> {
    let ws = get_workspace_context(conn)?;
    let target_currency = currency
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let target_mu = get_currency_minor_unit(conn, &target_currency)?;
    let today = today_in_timezone(&ws.timezone)?;
    let horizon_end = match horizon_days {
        Some(days) if days > 0 => today + Duration::days(days),
        _ => month_end(today.year(), today.month())?,
    };
    let horizon_end_str = horizon_end.format("%Y-%m-%d").to_string();
    let today_str = today.format("%Y-%m-%d").to_string();

    let mut rates_map = BTreeMap::new();
    let mut notes = Vec::new();
    let mut included_accounts = Vec::new();
    let mut excluded_accounts = Vec::new();
    let mut spendable_balance_minor: i64 = 0;

    let mut acct_stmt = conn.prepare(
        "SELECT a.id, a.name, a.account_type, a.currency_code, a.nature, a.is_spendable, la.id
         FROM account a
         LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
         WHERE a.is_archived = 0
         ORDER BY a.display_order ASC, a.name ASC;",
    )?;
    let accts = acct_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, i64>(5)? != 0,
                r.get::<_, Option<String>>(6)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(acct_stmt);

    let mut spendable_acct_ids = Vec::new();
    for (id, name, acct_type, curr, nature, is_spendable, la_opt) in accts {
        let native_mu = get_currency_minor_unit(conn, &curr)?;
        let raw_bal = match la_opt {
            Some(la_id) => postings_balance(conn, &la_id, Some(today))?,
            None => 0,
        };

        if nature != "asset" || !is_spendable {
            let reason = if acct_type == "savings" {
                "Savings accounts are excluded from spendable cash".to_string()
            } else if nature == "liability" {
                "Credit/liability accounts are excluded".to_string()
            } else {
                "Account marked non-spendable".to_string()
            };
            excluded_accounts.push(SafeToSpendExcludedAccount { id, name, reason });
            continue;
        }

        match convert_amount_with_rates(
            conn,
            raw_bal,
            &curr,
            &target_currency,
            today,
            &mut rates_map,
        )? {
            Some(conv) => {
                spendable_balance_minor = spendable_balance_minor.saturating_add(conv);
                spendable_acct_ids.push(id.clone());
                included_accounts.push(SafeToSpendAccount {
                    id,
                    name,
                    included: true,
                    balance: format_money(raw_bal, native_mu),
                    reason: format!("Spendable asset ({curr})"),
                });
            }
            None => {
                notes.push(format!(
                    "Missing FX rate for {curr} -> {target_currency}; '{name}' excluded from spendable sum"
                ));
                excluded_accounts.push(SafeToSpendExcludedAccount {
                    id,
                    name,
                    reason: format!("Missing exchange rate {curr}/{target_currency}"),
                });
            }
        }
    }

    // Pending outflows: strictly active (`is_archived = 0`) pending expense/repayment/transfer outflows on spendable accounts.
    let mut pending_outflows_minor: i64 = 0;
    if !spendable_acct_ids.is_empty() {
        let placeholders: Vec<String> = (2..2 + spendable_acct_ids.len())
            .map(|i| format!("?{i}"))
            .collect();
        let sql = format!(
            "SELECT currency_code, COALESCE(SUM(amount_minor), 0)
             FROM txn_transaction
             WHERE is_archived = 0
               AND status = 'pending'
               AND transaction_type IN ('expense', 'debt_repayment', 'transfer')
               AND occurred_on <= ?1
               AND account_id IN ({})
             GROUP BY currency_code;",
            placeholders.join(", ")
        );
        let mut stmt = conn.prepare(&sql)?;
        let mut params_vec: Vec<&dyn rusqlite::ToSql> =
            Vec::with_capacity(1 + spendable_acct_ids.len());
        params_vec.push(&horizon_end_str);
        for aid in &spendable_acct_ids {
            params_vec.push(aid);
        }
        let rows = stmt
            .query_map(rusqlite::params_from_iter(params_vec), |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        drop(stmt);

        for (curr, amt) in rows {
            if let Some(conv) = convert_amount_with_rates(
                conn,
                amt,
                &curr,
                &target_currency,
                today,
                &mut rates_map,
            )? {
                pending_outflows_minor = pending_outflows_minor.saturating_add(conv);
            } else {
                notes.push(format!(
                    "Pending outflows in {curr} omitted due to missing FX rate to {target_currency}"
                ));
            }
        }
    }

    // Reserved bills & planned savings: cleanly separated so `savings_plan` is NEVER double-counted!
    let mut reserved_bills_minor: i64 = 0;
    let mut planned_savings_minor: i64 = 0;
    let mut ob_stmt = conn.prepare(
        "SELECT kind, is_reserved, currency_code, amount_minor
         FROM recurring_obligation
         WHERE is_active = 1 AND next_due_date <= ?1;",
    )?;
    let obs = ob_stmt
        .query_map(params![horizon_end_str], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)? != 0,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(ob_stmt);

    for (kind, is_reserved, curr, amt) in obs {
        let conv_opt =
            convert_amount_with_rates(conn, amt, &curr, &target_currency, today, &mut rates_map)?;
        match conv_opt {
            Some(conv) => {
                if kind == "savings_plan" {
                    planned_savings_minor = planned_savings_minor.saturating_add(conv);
                } else if is_reserved {
                    reserved_bills_minor = reserved_bills_minor.saturating_add(conv);
                }
            }
            None => {
                notes.push(format!(
                    "Obligation in {curr} omitted due to missing FX rate to {target_currency}"
                ));
            }
        }
    }

    let raw_minor = spendable_balance_minor
        .saturating_sub(pending_outflows_minor)
        .saturating_sub(reserved_bills_minor)
        .saturating_sub(planned_savings_minor);
    let display_minor = raw_minor.max(0);

    Ok(SafeToSpendResponse {
        currency: target_currency,
        display: format_money(display_minor, target_mu),
        raw: format_money(raw_minor, target_mu),
        display_minor,
        raw_minor,
        is_negative: raw_minor < 0,
        horizon: SafeToSpendHorizon {
            start: today_str,
            end: horizon_end_str.clone(),
            label: format!("Through {horizon_end_str}"),
        },
        components: SafeToSpendComponents {
            spendable_balance: format_money(spendable_balance_minor, target_mu),
            pending_outflows: format_money(pending_outflows_minor, target_mu),
            reserved_bills: format_money(reserved_bills_minor, target_mu),
            planned_savings: format_money(planned_savings_minor, target_mu),
        },
        accounts: included_accounts,
        excluded_accounts,
        notes,
    })
}

// ----------------------------------------------------------------------------
// Daily Allowance (Fixes Defect #2: FX conversion, period awareness, deficit inclusion)
// ----------------------------------------------------------------------------

pub fn get_daily_allowance(
    conn: &mut Connection,
    currency: Option<&str>,
    period_kind: Option<&str>,
) -> AppResult<DailyAllowanceResponse> {
    let ws = get_workspace_context(conn)?;
    let target_currency = currency
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let target_mu = get_currency_minor_unit(conn, &target_currency)?;
    let today = today_in_timezone(&ws.timezone)?;

    let pk = match period_kind.unwrap_or("calendar_month") {
        "week" | "calendar_week" | "weekly" => PeriodKind::CalendarWeek,
        "year" | "calendar_year" | "yearly" => PeriodKind::CalendarYear,
        _ => PeriodKind::CalendarMonth,
    };
    let range = resolve_period(pk, &ws.timezone, Some(today), None, None, ws.week_start)?;
    let remaining_days = (range.end - today).num_days() + 1;

    // Ensure budgets are up-to-date first.
    let active_budgets = crate::domain::budgets::list_budgets(conn, false)?;
    let mut rates_map = BTreeMap::new();
    let mut included = Vec::new();
    let mut excluded = Vec::new();
    let mut flexible_remaining_minor: i64 = 0;

    for b in active_budgets {
        let Some(cp) = b.current_period else {
            continue;
        };
        let rem_native = cp.remaining_minor;
        let b_mu = get_currency_minor_unit(conn, &b.currency)?;
        if !b.is_flexible {
            excluded.push(DailyAllowanceBudgetItem {
                id: b.id,
                name: b.name,
                remaining: format_money(rem_native, b_mu),
                flexible: Some(false),
                reason: Some("Fixed budget excluded from flexible daily allowance".into()),
            });
            continue;
        }

        match convert_amount_with_rates(
            conn,
            rem_native,
            &b.currency,
            &target_currency,
            today,
            &mut rates_map,
        )? {
            Some(conv) => {
                // Include deficits (< 0) cleanly rather than silently dropping over-budget items!
                flexible_remaining_minor = flexible_remaining_minor.saturating_add(conv);
                included.push(DailyAllowanceBudgetItem {
                    id: b.id,
                    name: b.name,
                    remaining: format_money(conv, target_mu),
                    flexible: Some(true),
                    reason: None,
                });
            }
            None => {
                excluded.push(DailyAllowanceBudgetItem {
                    id: b.id,
                    name: b.name,
                    remaining: format_money(rem_native, b_mu),
                    flexible: Some(true),
                    reason: Some(format!(
                        "Missing exchange rate {}/{}",
                        b.currency, target_currency
                    )),
                });
            }
        }
    }

    let (state, allowance_minor, explanation) = if remaining_days <= 0 {
        (
            "period_ended".to_string(),
            0,
            "Selected budget period has ended.".to_string(),
        )
    } else if flexible_remaining_minor < 0 {
        (
            "over_budget".to_string(),
            0,
            format!(
                "Flexible budgets are over by {} across remaining {} day(s).",
                format_money(-flexible_remaining_minor, target_mu),
                remaining_days
            ),
        )
    } else {
        let per_day = (Decimal::from(flexible_remaining_minor) / Decimal::from(remaining_days))
            .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero)
            .to_i64()
            .unwrap_or(0);
        (
            "ok".to_string(),
            per_day,
            format!(
                "{} available across {} remaining day(s) in current period.",
                format_money(flexible_remaining_minor, target_mu),
                remaining_days
            ),
        )
    };

    Ok(DailyAllowanceResponse {
        currency: target_currency,
        period: DailyAllowancePeriodInfo {
            start: range.start.format("%Y-%m-%d").to_string(),
            end: range.end.format("%Y-%m-%d").to_string(),
            timezone: ws.timezone,
        },
        remaining_days: remaining_days.max(0),
        flexible_remaining: format_money(flexible_remaining_minor, target_mu),
        allowance: format_money(allowance_minor, target_mu),
        allowance_minor,
        state,
        explanation,
        budgets: included,
        excluded,
    })
}

// ----------------------------------------------------------------------------
// Emergency Fund (Fixes Defect #3: FX conversion of essential expenses & savings, real symbol)
// ----------------------------------------------------------------------------

fn ensure_emergency_config(conn: &mut Connection, default_currency: &str) -> AppResult<()> {
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM emergency_fund_config);",
        [],
        |r| r.get(0),
    )?;
    if !exists {
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO emergency_fund_config (
                id, target_months, designated_account_id, designated_goal_id,
                monthly_expense_override_minor, currency_code, updated_at
             ) VALUES (?1, 6, NULL, NULL, NULL, ?2, ?3);",
            params![uuid::Uuid::new_v4().to_string(), default_currency, now],
        )?;
    }
    Ok(())
}

pub fn get_emergency_fund_status(conn: &mut Connection) -> AppResult<EmergencyFundStatus> {
    let ws = get_workspace_context(conn)?;
    ensure_emergency_config(conn, &ws.reporting_currency)?;
    let today = today_in_timezone(&ws.timezone)?;
    let lookback_days = 90i64;
    let lookback_start = (today - Duration::days(lookback_days - 1))
        .format("%Y-%m-%d")
        .to_string();
    let today_str = today.format("%Y-%m-%d").to_string();

    let (
        _cfg_id,
        target_months,
        designated_acct_id,
        designated_goal_id,
        override_minor,
        currency,
    ): (String, i64, Option<String>, Option<String>, Option<i64>, String) = conn.query_row(
        "SELECT id, target_months, designated_account_id, designated_goal_id,
                monthly_expense_override_minor, currency_code
         FROM emergency_fund_config LIMIT 1;",
        [],
        |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        },
    )?;

    let target_mu = get_currency_minor_unit(conn, &currency)?;
    let symbol = get_currency_symbol(conn, &currency)?;
    let mut rates_map = BTreeMap::new();

    // Group trailing 90-day essential expenses by currency and convert cleanly.
    let mut ess_stmt = conn.prepare(
        "SELECT currency_code, COALESCE(SUM(amount_minor), 0)
         FROM txn_transaction
         WHERE is_archived = 0
           AND status = 'completed'
           AND transaction_type = 'expense'
           AND necessity = 'essential'
           AND occurred_on >= ?1
           AND occurred_on <= ?2
         GROUP BY currency_code;",
    )?;
    let ess_rows = ess_stmt
        .query_map(params![lookback_start, today_str], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(ess_stmt);

    let mut essential_90d_total_minor: i64 = 0;
    for (src_curr, amt) in ess_rows {
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &src_curr, &currency, today, &mut rates_map)?
        {
            essential_90d_total_minor = essential_90d_total_minor.saturating_add(conv);
        }
    }

    let computed_monthly_expense_minor = (Decimal::from(essential_90d_total_minor)
        / Decimal::from(3))
    .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero)
    .to_i64()
    .unwrap_or(0);

    let is_override = override_minor.is_some();
    let monthly_essential_expense_minor = override_minor.unwrap_or(computed_monthly_expense_minor);
    let target_amount_minor = monthly_essential_expense_minor.saturating_mul(target_months);

    // Resolve current emergency savings in config currency.
    let mut designated_account_name = None;
    let mut designated_goal_name = None;
    let mut has_earmark_conflict = false;
    let mut conflict_details = None;
    let mut current_savings_minor: i64 = 0;

    if let Some(ref gid) = designated_goal_id {
        let goals = crate::domain::savings::list_savings_goals(conn, true)?;
        if let Some(g) = goals.into_iter().find(|g| g.id == *gid) {
            designated_goal_name = Some(g.name);
            if let Some(conv) = convert_amount_with_rates(
                conn,
                g.current_amount_minor,
                &g.currency,
                &currency,
                today,
                &mut rates_map,
            )? {
                current_savings_minor = conv;
            }
        }
    } else if let Some(ref aid) = designated_acct_id {
        let acct_row: Option<(String, String, Option<String>)> = conn
            .query_row(
                "SELECT a.name, a.currency_code, la.id
                 FROM account a
                 LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
                 WHERE a.id = ?1;",
                params![aid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        if let Some((aname, acurr, la_opt)) = acct_row {
            designated_account_name = Some(aname.clone());
            let bal = match la_opt {
                Some(la_id) => postings_balance(conn, &la_id, Some(today))?.max(0),
                None => 0,
            };
            let earmarked: i64 = conn.query_row(
                "SELECT COALESCE(SUM(sa.allocated_minor), 0)
                 FROM savings_allocation sa
                 JOIN savings_goal sg ON sg.id = sa.goal_id
                 WHERE sa.account_id = ?1 AND sg.is_archived = 0;",
                params![aid],
                |r| r.get(0),
            )?;
            let net_bal = bal.saturating_sub(earmarked).max(0);
            if earmarked > 0 {
                has_earmark_conflict = true;
                let earmarked_conv = convert_amount_with_rates(
                    conn,
                    earmarked,
                    &acurr,
                    &currency,
                    today,
                    &mut rates_map,
                )?
                .unwrap_or(earmarked);
                conflict_details = Some(format!(
                    "{symbol}{} in '{aname}' is earmarked to other savings goals and excluded.",
                    format_money(earmarked_conv, target_mu)
                ));
            }
            if let Some(conv) =
                convert_amount_with_rates(conn, net_bal, &acurr, &currency, today, &mut rates_map)?
            {
                current_savings_minor = conv;
            }
        }
    } else {
        // Default: sum unallocated balances across all active savings accounts.
        let mut s_stmt = conn.prepare(
            "SELECT a.currency_code, la.id,
                    COALESCE((SELECT SUM(sa.allocated_minor)
                              FROM savings_allocation sa
                              JOIN savings_goal sg ON sg.id = sa.goal_id
                              WHERE sa.account_id = a.id AND sg.is_archived = 0), 0)
             FROM account a
             LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id
             WHERE a.is_archived = 0 AND a.account_type = 'savings';",
        )?;
        let rows = s_stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, i64>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        drop(s_stmt);

        for (curr, la_opt, earmarked) in rows {
            let bal = match la_opt {
                Some(la_id) => postings_balance(conn, &la_id, Some(today))?.max(0),
                None => 0,
            };
            let net = bal.saturating_sub(earmarked).max(0);
            if let Some(conv) =
                convert_amount_with_rates(conn, net, &curr, &currency, today, &mut rates_map)?
            {
                current_savings_minor = current_savings_minor.saturating_add(conv);
            }
        }
    }

    let remaining_target_minor = (target_amount_minor - current_savings_minor).max(0);
    let progress_percent = if target_amount_minor > 0 {
        let pct = (Decimal::from(current_savings_minor) * Decimal::from(100)
            / Decimal::from(target_amount_minor))
        .round_dp(2);
        pct.to_string().parse::<f64>().unwrap_or(0.0).min(100.0)
    } else if current_savings_minor > 0 {
        100.0
    } else {
        0.0
    };

    Ok(EmergencyFundStatus {
        target_months,
        designated_account_id: designated_acct_id,
        designated_account_name,
        designated_goal_id,
        designated_goal_name,
        is_override,
        monthly_essential_expense: format_money(monthly_essential_expense_minor, target_mu),
        monthly_essential_expense_minor,
        computed_monthly_expense: format_money(computed_monthly_expense_minor, target_mu),
        computed_monthly_expense_minor,
        override_monthly_expense: override_minor.map(|m| format_money(m, target_mu)),
        target_amount: format_money(target_amount_minor, target_mu),
        target_amount_minor,
        current_savings: format_money(current_savings_minor, target_mu),
        current_savings_minor,
        remaining_target: format_money(remaining_target_minor, target_mu),
        remaining_target_minor,
        progress_percent,
        currency,
        has_earmark_conflict,
        conflict_details,
        lookback_days,
    })
}

pub fn update_emergency_fund_config(
    conn: &mut Connection,
    input: UpdateEmergencyFundConfigInput,
) -> AppResult<EmergencyFundStatus> {
    let ws = get_workspace_context(conn)?;
    ensure_emergency_config(conn, &ws.reporting_currency)?;

    let (cfg_id, curr_months, curr_acct, curr_goal, curr_override, curr_currency): (
        String,
        i64,
        Option<String>,
        Option<String>,
        Option<i64>,
        String,
    ) = conn.query_row(
        "SELECT id, target_months, designated_account_id, designated_goal_id,
                monthly_expense_override_minor, currency_code
         FROM emergency_fund_config LIMIT 1;",
        [],
        |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        },
    )?;

    let currency_code = match input.currency_code {
        Some(c) => {
            let clean = c.trim().to_ascii_uppercase();
            let _ = get_currency_minor_unit(conn, &clean)?;
            clean
        }
        None => curr_currency,
    };
    let mu = get_currency_minor_unit(conn, &currency_code)?;

    let target_months = match input.target_months {
        Some(m) => {
            if !(1..=60).contains(&m) {
                return Err(AppError::validation_field(
                    "target_months",
                    "target_months must be between 1 and 60",
                ));
            }
            m
        }
        None => curr_months,
    };

    let designated_acct = match input.designated_account_id {
        Some(opt) => {
            if let Some(ref aid) = opt {
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM account WHERE id = ?1 AND is_archived = 0);",
                    params![aid],
                    |r| r.get(0),
                )?;
                if !exists {
                    return Err(AppError::NotFound("Designated account not found".into()));
                }
            }
            opt
        }
        None => curr_acct,
    };

    let designated_goal = match input.designated_goal_id {
        Some(opt) => {
            if let Some(ref gid) = opt {
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM savings_goal WHERE id = ?1 AND is_archived = 0);",
                    params![gid],
                    |r| r.get(0),
                )?;
                if !exists {
                    return Err(AppError::NotFound(
                        "Designated savings goal not found".into(),
                    ));
                }
            }
            opt
        }
        None => curr_goal,
    };

    let override_minor = if input.clear_override.unwrap_or(false) {
        None
    } else {
        match input.monthly_expense_override {
            Some(Some(ref s)) if !s.trim().is_empty() => {
                let m = parse_money(s, &currency_code, mu)?;
                if m.amount_minor <= 0 {
                    return Err(AppError::validation_field(
                        "monthly_expense_override",
                        "Monthly expense override must be positive",
                    ));
                }
                Some(m.amount_minor)
            }
            Some(_) => None,
            None => curr_override,
        }
    };

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE emergency_fund_config
         SET target_months = ?1, designated_account_id = ?2, designated_goal_id = ?3,
             monthly_expense_override_minor = ?4, currency_code = ?5, updated_at = ?6
         WHERE id = ?7;",
        params![
            target_months,
            designated_acct,
            designated_goal,
            override_minor,
            currency_code,
            now,
            cfg_id
        ],
    )?;

    get_emergency_fund_status(conn)
}

pub fn get_emergency_fund_projection(
    conn: &mut Connection,
    monthly_contribution: &str,
) -> AppResult<EmergencyFundProjection> {
    let status = get_emergency_fund_status(conn)?;
    let mu = get_currency_minor_unit(conn, &status.currency)?;
    let monthly = parse_money(monthly_contribution, &status.currency, mu)?;
    if monthly.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "monthly_contribution",
            "Monthly contribution must be positive",
        ));
    }

    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;

    let (months_to_target, days_to_target, projected_completion_date) =
        if status.remaining_target_minor <= 0 {
            (Some(0), Some(0), Some(today.format("%Y-%m-%d").to_string()))
        } else {
            let months = (Decimal::from(status.remaining_target_minor)
                / Decimal::from(monthly.amount_minor))
            .ceil()
            .to_i64()
            .unwrap_or(0);
            let days = months * 30;
            let date = (today + Duration::days(days))
                .format("%Y-%m-%d")
                .to_string();
            (Some(months), Some(days), Some(date))
        };

    Ok(EmergencyFundProjection {
        target_amount_minor: status.target_amount_minor,
        current_savings_minor: status.current_savings_minor,
        remaining_target_minor: status.remaining_target_minor,
        monthly_contribution_minor: monthly.amount_minor,
        currency: status.currency,
        months_to_target,
        days_to_target,
        projected_completion_date,
    })
}

/// Expose `compute_category_spent_minor` usage check for cross-module analytics.
#[allow(dead_code)]
fn _touch_budget_spent(
    conn: &Connection,
    cats: &[String],
    curr: &str,
    s: NaiveDate,
    e: NaiveDate,
) -> AppResult<i64> {
    compute_category_spent_minor(conn, cats, curr, s, e)
}
