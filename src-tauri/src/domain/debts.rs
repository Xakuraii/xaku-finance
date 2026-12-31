use std::str::FromStr;

use chrono::{Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};

use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::{
    get_or_create_account_ledger_account, get_or_create_category_ledger_account,
    get_system_ledger_account_id, post_entry, postings_balance, EntrySpec, PostingSpec,
};
use crate::domain::money::{format_money, parse_money};
use crate::domain::settings::{get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiabilityRecord {
    pub id: String,
    pub name: String,
    pub direction: String,
    pub liability_type: String,
    pub currency: String,
    pub minor_unit: u8,
    pub original_principal: String,
    pub original_principal_minor: i64,
    pub outstanding_principal: String,
    pub outstanding_principal_minor: i64,
    pub paid_principal: String,
    pub paid_principal_minor: i64,
    pub progress_percent: f64,
    pub interest_rate: Option<String>,
    pub interest_type: String,
    pub lender: Option<String>,
    pub due_day: Option<i64>,
    pub next_due_date: Option<String>,
    pub linked_account_id: Option<String>,
    pub linked_account_name: Option<String>,
    pub funding_mode: String,
    pub ledger_account_id: String,
    pub status: String,
    pub is_archived: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateLiabilityInput {
    pub name: String,
    pub direction: Option<String>,
    pub original_principal: String,
    pub currency: String,
    pub liability_type: Option<String>,
    pub interest_rate: Option<String>,
    pub interest_type: Option<String>,
    pub lender: Option<String>,
    pub due_day: Option<i64>,
    pub next_due_date: Option<String>,
    pub linked_account_id: Option<String>,
    pub funding_mode: Option<String>,
    pub initial_disbursement_account_id: Option<String>,
    pub disbursement_date: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateLiabilityInput {
    pub name: Option<String>,
    pub direction: Option<String>,
    pub interest_rate: Option<Option<String>>,
    pub interest_type: Option<String>,
    pub lender: Option<Option<String>>,
    pub due_day: Option<Option<i64>>,
    pub next_due_date: Option<Option<String>>,
    pub status: Option<String>,
    pub funding_mode: Option<String>,
    pub notes: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtRepaymentRecord {
    pub id: String,
    pub liability_id: String,
    pub transaction_id: String,
    pub principal_amount: String,
    pub principal_minor: i64,
    pub interest_amount: String,
    pub interest_minor: i64,
    pub fee_amount: String,
    pub fee_minor: i64,
    pub total_amount: String,
    pub total_amount_minor: i64,
    pub currency: String,
    pub paid_on: String,
    pub note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecordRepaymentInput {
    pub paying_account_id: String,
    pub principal_amount: String,
    pub interest_amount: Option<String>,
    pub fee_amount: Option<String>,
    pub paid_on: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtInterestRecord {
    pub id: String,
    pub liability_id: String,
    pub period_start: String,
    pub period_end: String,
    pub amount: String,
    pub amount_minor: i64,
    pub rate_used: Option<String>,
    pub interest_type: String,
    pub posted_transaction_id: Option<String>,
    pub note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecordAccruedInterestInput {
    pub amount: Option<String>,
    pub period_start: String,
    pub period_end: String,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtProjection {
    pub liability_id: String,
    pub currency: String,
    pub outstanding_principal_minor: i64,
    pub interest_rate: Option<f64>,
    pub monthly_payment_minor: Option<i64>,
    pub estimated_months_to_payoff: Option<i64>,
    pub total_interest_minor: Option<i64>,
    pub projected_payoff_date: Option<String>,
}

struct RawLiability {
    id: String,
    name: String,
    direction: String,
    liability_type: String,
    currency: String,
    original_principal_minor: i64,
    interest_rate: Option<String>,
    interest_type: String,
    lender: Option<String>,
    due_day: Option<i64>,
    next_due_date: Option<String>,
    linked_account_id: Option<String>,
    linked_account_name: Option<String>,
    funding_mode: String,
    ledger_account_id: String,
    status: String,
    is_archived: bool,
    notes: Option<String>,
    created_at: String,
    updated_at: String,
}

fn load_raw_liability(conn: &Connection, liability_id: &str) -> AppResult<RawLiability> {
    conn.query_row(
        "SELECT l.id, l.name, l.liability_type, l.currency_code, l.original_principal_minor,
                l.interest_rate, l.interest_type, l.lender, l.due_day, l.next_due_date,
                l.linked_account_id, a.name, l.ledger_account_id, l.status, l.is_archived,
                l.notes, l.created_at, l.updated_at, l.direction, l.funding_mode
         FROM liability l
         LEFT JOIN account a ON a.id = l.linked_account_id
         WHERE l.id = ?1;",
        params![liability_id],
        |r| {
            let raw_dir: Option<String> = r.get(18)?;
            let direction = raw_dir
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "borrow".to_string());
            let funding_mode = r
                .get::<_, Option<String>>(19)?
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "from_system".to_string());
            Ok(RawLiability {
                id: r.get(0)?,
                name: r.get(1)?,
                direction,
                liability_type: r.get(2)?,
                currency: r.get(3)?,
                original_principal_minor: r.get(4)?,
                interest_rate: r.get(5)?,
                interest_type: r.get(6)?,
                lender: r.get(7)?,
                due_day: r.get(8)?,
                next_due_date: r.get(9)?,
                linked_account_id: r.get(10)?,
                linked_account_name: r.get(11)?,
                funding_mode,
                ledger_account_id: r.get(12)?,
                status: r.get(13)?,
                is_archived: r.get::<_, i64>(14)? != 0,
                notes: r.get(15)?,
                created_at: r.get(16)?,
                updated_at: r.get(17)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Liability '{liability_id}' not found")))
}

fn assemble_liability(conn: &Connection, raw: RawLiability) -> AppResult<LiabilityRecord> {
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let raw_bal = postings_balance(conn, &raw.ledger_account_id, None)?;
    // Liabilities carry credit (negative) ledger balances; outstanding principal is -raw_bal.
    let outstanding_principal_minor = (-raw_bal).max(0);
    let paid_principal_minor: i64 = conn.query_row(
        "SELECT COALESCE(SUM(principal_minor), 0) FROM debt_repayment WHERE liability_id = ?1;",
        params![raw.id],
        |r| r.get(0),
    )?;

    let denom = raw
        .original_principal_minor
        .max(paid_principal_minor + outstanding_principal_minor);
    let progress_percent = if denom > 0 {
        let ratio = (Decimal::from(denom - outstanding_principal_minor) * Decimal::from(100)
            / Decimal::from(denom))
        .round_dp(2);
        ratio
            .to_string()
            .parse::<f64>()
            .unwrap_or(0.0)
            .clamp(0.0, 100.0)
    } else {
        0.0
    };

    Ok(LiabilityRecord {
        id: raw.id,
        name: raw.name,
        direction: raw.direction,
        liability_type: raw.liability_type,
        currency: raw.currency,
        minor_unit,
        original_principal: format_money(raw.original_principal_minor, minor_unit),
        original_principal_minor: raw.original_principal_minor,
        outstanding_principal: format_money(outstanding_principal_minor, minor_unit),
        outstanding_principal_minor,
        paid_principal: format_money(paid_principal_minor, minor_unit),
        paid_principal_minor,
        progress_percent,
        interest_rate: raw.interest_rate,
        interest_type: raw.interest_type,
        lender: raw.lender,
        due_day: raw.due_day,
        next_due_date: raw.next_due_date,
        linked_account_id: raw.linked_account_id,
        linked_account_name: raw.linked_account_name,
        funding_mode: raw.funding_mode,
        ledger_account_id: raw.ledger_account_id,
        status: raw.status,
        is_archived: raw.is_archived,
        notes: raw.notes,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
    })
}

/// Resolve (or lazily create) a dedicated expense `category` and its `ledger_account` for
/// `"Interest"` or `"Bank Fees"` so debt interest & fees reconcile cleanly with Reports.
fn get_system_expense_category_and_ledger(
    tx: &Transaction<'_>,
    category_name: &str,
    currency_code: &str,
) -> AppResult<(String, String)> {
    let existing: Option<String> = tx
        .query_row(
            "SELECT id FROM category WHERE kind = 'expense' AND lower(name) = lower(?1) LIMIT 1;",
            params![category_name],
            |r| r.get(0),
        )
        .optional()?;

    let cat_id = if let Some(id) = existing {
        id
    } else {
        let id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        tx.execute(
            "INSERT INTO category (id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at)
             VALUES (?1, ?2, 'expense', NULL, 'percent', '#e11d48', 1, 86, 0, NULL, ?3, ?3);",
            params![id, category_name, now],
        )?;
        id
    };

    let ledger_id = get_or_create_category_ledger_account(
        tx,
        &cat_id,
        "expense",
        category_name,
        currency_code,
    )?;
    Ok((cat_id, ledger_id))
}

fn validate_interest_settings(
    interest_type: &str,
    interest_rate: Option<String>,
) -> AppResult<(String, Option<String>)> {
    if !matches!(interest_type, "none" | "simple" | "compound") {
        return Err(AppError::validation_field(
            "interest_type",
            "Interest type must be 'none', 'simple', or 'compound'",
        ));
    }
    match interest_type {
        "none" => {
            if let Some(ref r) = interest_rate {
                if !r.trim().is_empty() {
                    let dec = Decimal::from_str(r.trim()).map_err(|_| {
                        AppError::validation_field("interest_rate", "Invalid interest rate")
                    })?;
                    if dec < Decimal::ZERO {
                        return Err(AppError::validation_field(
                            "interest_rate",
                            "Interest rate cannot be negative",
                        ));
                    }
                    return Ok(("none".to_string(), Some(dec.normalize().to_string())));
                }
            }
            Ok(("none".to_string(), None))
        }
        other => {
            let raw = interest_rate.ok_or_else(|| {
                AppError::validation_field(
                    "interest_rate",
                    format!("Interest type '{other}' requires an interest_rate"),
                )
            })?;
            let dec = Decimal::from_str(raw.trim()).map_err(|_| {
                AppError::validation_field("interest_rate", "Invalid annual interest rate")
            })?;
            if dec < Decimal::ZERO || dec > Decimal::from(500) {
                return Err(AppError::validation_field(
                    "interest_rate",
                    "Interest rate must be between 0 and 500%",
                ));
            }
            Ok((other.to_string(), Some(dec.normalize().to_string())))
        }
    }
}

pub fn list_liabilities(
    conn: &Connection,
    include_archived: bool,
) -> AppResult<Vec<LiabilityRecord>> {
    let sql = if include_archived {
        "SELECT l.id, l.name, l.liability_type, l.currency_code, l.original_principal_minor,
                l.interest_rate, l.interest_type, l.lender, l.due_day, l.next_due_date,
                l.linked_account_id, a.name, l.ledger_account_id, l.status, l.is_archived,
                l.notes, l.created_at, l.updated_at, l.direction, l.funding_mode
         FROM liability l
         LEFT JOIN account a ON a.id = l.linked_account_id
         ORDER BY l.is_archived ASC, l.status ASC, l.name ASC;"
    } else {
        "SELECT l.id, l.name, l.liability_type, l.currency_code, l.original_principal_minor,
                l.interest_rate, l.interest_type, l.lender, l.due_day, l.next_due_date,
                l.linked_account_id, a.name, l.ledger_account_id, l.status, l.is_archived,
                l.notes, l.created_at, l.updated_at, l.direction, l.funding_mode
         FROM liability l
         LEFT JOIN account a ON a.id = l.linked_account_id
         WHERE l.is_archived = 0
         ORDER BY l.status ASC, l.name ASC;"
    };
    let mut stmt = conn.prepare(sql)?;
    let raws = stmt
        .query_map([], |r| {
            let raw_dir: Option<String> = r.get(18)?;
            let direction = raw_dir
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "borrow".to_string());
            let funding_mode = r
                .get::<_, Option<String>>(19)?
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "from_system".to_string());
            Ok(RawLiability {
                id: r.get(0)?,
                name: r.get(1)?,
                direction,
                liability_type: r.get(2)?,
                currency: r.get(3)?,
                original_principal_minor: r.get(4)?,
                interest_rate: r.get(5)?,
                interest_type: r.get(6)?,
                lender: r.get(7)?,
                due_day: r.get(8)?,
                next_due_date: r.get(9)?,
                linked_account_id: r.get(10)?,
                linked_account_name: r.get(11)?,
                funding_mode,
                ledger_account_id: r.get(12)?,
                status: r.get(13)?,
                is_archived: r.get::<_, i64>(14)? != 0,
                notes: r.get(15)?,
                created_at: r.get(16)?,
                updated_at: r.get(17)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let mut out = Vec::with_capacity(raws.len());
    for r in raws {
        out.push(assemble_liability(conn, r)?);
    }
    Ok(out)
}

pub fn create_liability(
    conn: &mut Connection,
    input: CreateLiabilityInput,
) -> AppResult<LiabilityRecord> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::validation_field(
            "name",
            "Liability name cannot be empty",
        ));
    }

    let direction = input
        .direction
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("borrow")
        .to_string();
    if !matches!(direction.as_str(), "borrow" | "lend") {
        return Err(AppError::validation_field(
            "direction",
            "Direction must be 'borrow' or 'lend'",
        ));
    }

    let liability_type = input
        .liability_type
        .unwrap_or_else(|| "family_loan".to_string());
    if !matches!(
        liability_type.as_str(),
        "personal_loan" | "student_loan" | "credit_card" | "mortgage" | "family_loan" | "other"
    ) {
        return Err(AppError::validation_field(
            "liability_type",
            format!("Unsupported liability type '{liability_type}'"),
        ));
    }

    let currency = input.currency.trim().to_ascii_uppercase();
    let minor_unit = get_currency_minor_unit(conn, &currency)?;
    let principal = parse_money(&input.original_principal, &currency, minor_unit)?;
    if principal.amount_minor <= 0 {
        return Err(AppError::validation_field(
            "original_principal",
            "Original principal must be greater than zero",
        ));
    }

    let itype_raw = input.interest_type.unwrap_or_else(|| "none".to_string());
    let (interest_type, interest_rate) =
        validate_interest_settings(&itype_raw, input.interest_rate)?;

    if let Some(d) = input.due_day {
        if !(1..=31).contains(&d) {
            return Err(AppError::validation_field(
                "due_day",
                "due_day must be between 1 and 31",
            ));
        }
    }

    let next_due_date = match input.next_due_date {
        Some(ref s) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("next_due_date", "Expected YYYY-MM-DD"))?;
            Some(d.format("%Y-%m-%d").to_string())
        }
        _ => None,
    };

    if let Some(ref linked_id) = input.linked_account_id {
        let (acct_curr, acct_arch): (String, bool) = conn
            .query_row(
                "SELECT currency_code, is_archived FROM account WHERE id = ?1;",
                params![linked_id],
                |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound("Linked account not found".into()))?;
        if acct_arch || acct_curr != currency {
            return Err(AppError::validation_field(
                "linked_account_id",
                "Linked account must be active and match liability currency",
            ));
        }
    }

    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let disbursement_date = match input.disbursement_date {
        Some(ref s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("disbursement_date", "Expected YYYY-MM-DD"))?,
        _ => today,
    };

    let disb_acct_info: Option<(String, String, String, bool)> =
        if let Some(ref disb_id) = input.initial_disbursement_account_id {
            let row: (String, String, String, bool) = conn
                .query_row(
                    "SELECT name, nature, currency_code, is_archived FROM account WHERE id = ?1;",
                    params![disb_id],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, String>(2)?,
                            r.get::<_, i64>(3)? != 0,
                        ))
                    },
                )
                .optional()?
                .ok_or_else(|| AppError::NotFound("Disbursement account not found".into()))?;
            if row.3 || row.2 != currency {
                return Err(AppError::validation_field(
                    "initial_disbursement_account_id",
                    "Disbursement account must be active and match liability currency",
                ));
            }
            Some((disb_id.clone(), row.0, row.1, row.3))
        } else {
            None
        };

    let id = uuid::Uuid::new_v4().to_string();
    let ledger_acct_id = uuid::Uuid::new_v4().to_string();
    let code = format!("liability:{id}");
    let now = Utc::now().to_rfc3339();

    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO ledger_account
            (id, kind, code, name, currency_code, is_system, owner_type, owner_id, is_active, created_at, updated_at)
         VALUES (?1, 'liability', ?2, ?3, ?4, 0, 'liability', ?5, 1, ?6, ?6);",
        params![
            ledger_acct_id,
            code,
            format!("{name} ({currency})"),
            currency,
            id,
            now
        ],
    )?;

    let funding_mode = input
        .funding_mode
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            if disb_acct_info.is_some() {
                "from_system".to_string()
            } else {
                "direct_opening".to_string()
            }
        });
    if !matches!(funding_mode.as_str(), "from_system" | "direct_opening") {
        return Err(AppError::validation_field(
            "funding_mode",
            "funding_mode must be 'from_system' or 'direct_opening'",
        ));
    }

    tx.execute(
        "INSERT INTO liability (
            id, name, direction, liability_type, currency_code, original_principal_minor,
            interest_rate, interest_type, lender, due_day, next_due_date,
            linked_account_id, funding_mode, ledger_account_id, status, is_archived, notes,
            created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 'active', 0, ?15, ?16, ?16);",
        params![
            id,
            name,
            direction,
            liability_type,
            currency,
            principal.amount_minor,
            interest_rate,
            interest_type,
            input.lender,
            input.due_day,
            next_due_date,
            input.linked_account_id,
            funding_mode,
            ledger_acct_id,
            input.notes,
            now
        ],
    )?;

    let (counter_ledger_id, source_type, source_id, entry_type, disb_tx_id) =
        if let Some((acct_id, acct_name, acct_nature, _)) = disb_acct_info {
            let acct_ledger = get_or_create_account_ledger_account(
                &tx,
                &acct_id,
                &acct_nature,
                &acct_name,
                &currency,
            )?;
            let tx_id = uuid::Uuid::new_v4().to_string();
            (
                acct_ledger,
                "transaction".to_string(),
                tx_id.clone(),
                "debt_disbursement".to_string(),
                Some((tx_id, acct_id)),
            )
        } else {
            let eq_id = get_system_ledger_account_id(&tx, "equity:opening_balance", &currency)?;
            (
                eq_id,
                "liability".to_string(),
                id.clone(),
                "opening_balance".to_string(),
                None,
            )
        };

    // Insert transaction shell before posting when disbursement account is used, then link JE.
    if let Some((ref tx_id, ref acct_id)) = disb_tx_id {
        tx.execute(
            "INSERT INTO txn_transaction (
                id, account_id, currency_code, transaction_type, status, amount_minor,
                occurred_on, title, description, notes, merchant, category_id, necessity,
                is_split, version, current_journal_entry_id, counterparty_transaction_id,
                is_archived, archived_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 'debt_disbursement', 'completed', ?4, ?5, ?6, ?7, NULL, ?8, NULL, NULL, 0, 1, NULL, NULL, 0, NULL, ?9, ?9);",
            params![
                tx_id,
                acct_id,
                currency,
                principal.amount_minor,
                disbursement_date.format("%Y-%m-%d").to_string(),
                format!("Loan Disbursement: {name}"),
                input.notes,
                input.lender,
                now
            ],
        )?;
    }

    let je = post_entry(
        &tx,
        EntrySpec {
            entry_type,
            status: "posted".to_string(),
            effective_date: disbursement_date,
            source_type,
            source_id: Some(source_id),
            description: Some(format!("Initial principal for {name}")),
            fx_snapshot: serde_json::json!({}),
            reverses_entry_id: None,
            postings: vec![
                PostingSpec {
                    ledger_account_id: counter_ledger_id,
                    currency_code: currency.clone(),
                    amount_minor: principal.amount_minor,
                    memo: Some(format!("Principal for {name}")),
                },
                PostingSpec {
                    ledger_account_id: ledger_acct_id.clone(),
                    currency_code: currency.clone(),
                    amount_minor: -principal.amount_minor,
                    memo: Some(format!("Liability recognized: {name}")),
                },
            ],
        },
    )?;

    if let Some((ref tx_id, _)) = disb_tx_id {
        tx.execute(
            "UPDATE txn_transaction SET current_journal_entry_id = ?1 WHERE id = ?2;",
            params![je.id, tx_id],
        )?;
    }

    tx.commit()?;

    let raw = load_raw_liability(conn, &id)?;
    assemble_liability(conn, raw)
}

pub fn update_liability(
    conn: &mut Connection,
    liability_id: &str,
    input: UpdateLiabilityInput,
) -> AppResult<LiabilityRecord> {
    let existing = load_raw_liability(conn, liability_id)?;

    let name = match input.name {
        Some(n) => {
            let t = n.trim();
            if t.is_empty() {
                return Err(AppError::validation_field(
                    "name",
                    "Liability name cannot be empty",
                ));
            }
            t.to_string()
        }
        None => existing.name.clone(),
    };

    let itype = input
        .interest_type
        .unwrap_or_else(|| existing.interest_type.clone());
    let irate = match input.interest_rate {
        Some(opt) => opt,
        None => existing.interest_rate.clone(),
    };
    let (interest_type, interest_rate) = validate_interest_settings(&itype, irate)?;

    let direction = match input.direction {
        Some(ref d) => {
            let trimmed = d.trim();
            if !matches!(trimmed, "borrow" | "lend") {
                return Err(AppError::validation_field(
                    "direction",
                    "Direction must be 'borrow' or 'lend'",
                ));
            }
            trimmed.to_string()
        }
        None => existing.direction.clone(),
    };
    let lender = input.lender.unwrap_or(existing.lender.clone());
    let due_day = match input.due_day {
        Some(Some(d)) => {
            if !(1..=31).contains(&d) {
                return Err(AppError::validation_field(
                    "due_day",
                    "due_day must be between 1 and 31",
                ));
            }
            Some(d)
        }
        Some(None) => None,
        None => existing.due_day,
    };

    let next_due_date = match input.next_due_date {
        Some(Some(s)) if !s.trim().is_empty() => {
            let d = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("next_due_date", "Expected YYYY-MM-DD"))?;
            Some(d.format("%Y-%m-%d").to_string())
        }
        Some(_) => None,
        None => existing.next_due_date.clone(),
    };

    let status = match input.status {
        Some(s) => {
            if !matches!(s.as_str(), "active" | "paid_off" | "archived") {
                return Err(AppError::validation_field("status", "Invalid status"));
            }
            s
        }
        None => existing.status.clone(),
    };
    let funding_mode = match input.funding_mode {
        Some(ref m) => {
            let trimmed = m.trim();
            if !matches!(trimmed, "from_system" | "direct_opening") {
                return Err(AppError::validation_field(
                    "funding_mode",
                    "funding_mode must be 'from_system' or 'direct_opening'",
                ));
            }
            trimmed.to_string()
        }
        None => existing.funding_mode.clone(),
    };
    let notes = input.notes.unwrap_or(existing.notes.clone());

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE liability
         SET name = ?1, direction = ?2, interest_rate = ?3, interest_type = ?4, lender = ?5,
             due_day = ?6, next_due_date = ?7, status = ?8, funding_mode = ?9, notes = ?10, updated_at = ?11
         WHERE id = ?12;",
        params![
            name,
            direction,
            interest_rate,
            interest_type,
            lender,
            due_day,
            next_due_date,
            status,
            funding_mode,
            notes,
            now,
            liability_id
        ],
    )?;

    let raw = load_raw_liability(conn, liability_id)?;
    assemble_liability(conn, raw)
}

pub fn archive_liability(conn: &mut Connection, liability_id: &str) -> AppResult<LiabilityRecord> {
    let existing = load_raw_liability(conn, liability_id)?;
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE liability SET is_archived = 1, status = 'archived', updated_at = ?1 WHERE id = ?2;",
        params![now, liability_id],
    )?;
    tx.execute(
        "UPDATE ledger_account SET is_active = 0, updated_at = ?1 WHERE id = ?2;",
        params![now, existing.ledger_account_id],
    )?;
    tx.commit()?;

    let raw = load_raw_liability(conn, liability_id)?;
    assemble_liability(conn, raw)
}

pub fn restore_liability(conn: &mut Connection, liability_id: &str) -> AppResult<LiabilityRecord> {
    let existing = load_raw_liability(conn, liability_id)?;
    let outstanding = (-postings_balance(conn, &existing.ledger_account_id, None)?).max(0);
    let next_status = if outstanding == 0 {
        "paid_off"
    } else {
        "active"
    };
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE liability SET is_archived = 0, status = ?1, updated_at = ?2 WHERE id = ?3;",
        params![next_status, now, liability_id],
    )?;
    tx.execute(
        "UPDATE ledger_account SET is_active = 1, updated_at = ?1 WHERE id = ?2;",
        params![now, existing.ledger_account_id],
    )?;
    tx.commit()?;

    let raw = load_raw_liability(conn, liability_id)?;
    assemble_liability(conn, raw)
}

pub fn list_debt_repayments(
    conn: &Connection,
    liability_id: &str,
) -> AppResult<Vec<DebtRepaymentRecord>> {
    let raw = load_raw_liability(conn, liability_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;

    let mut stmt = conn.prepare(
        "SELECT id, liability_id, transaction_id, principal_minor, interest_minor,
                fee_minor, currency_code, paid_on, note, created_at
         FROM debt_repayment
         WHERE liability_id = ?1
         ORDER BY paid_on DESC, created_at DESC;",
    )?;
    let rows = stmt
        .query_map(params![liability_id], |r| {
            let p: i64 = r.get(3)?;
            let i: i64 = r.get(4)?;
            let f: i64 = r.get(5)?;
            let total = p.saturating_add(i).saturating_add(f);
            Ok(DebtRepaymentRecord {
                id: r.get(0)?,
                liability_id: r.get(1)?,
                transaction_id: r.get(2)?,
                principal_amount: format_money(p, minor_unit),
                principal_minor: p,
                interest_amount: format_money(i, minor_unit),
                interest_minor: i,
                fee_amount: format_money(f, minor_unit),
                fee_minor: f,
                total_amount: format_money(total, minor_unit),
                total_amount_minor: total,
                currency: r.get(6)?,
                paid_on: r.get(7)?,
                note: r.get(8)?,
                created_at: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// Record a balanced debt repayment linking `txn_transaction.current_journal_entry_id`
/// and debiting principal, interest, and bank fees appropriately (fixes Defect #10).
pub fn record_debt_repayment(
    conn: &mut Connection,
    liability_id: &str,
    input: RecordRepaymentInput,
) -> AppResult<DebtRepaymentRecord> {
    let raw = load_raw_liability(conn, liability_id)?;
    if raw.is_archived {
        return Err(AppError::Conflict(
            "Cannot record repayment on an archived liability".into(),
        ));
    }
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;

    let principal = parse_money(&input.principal_amount, &raw.currency, minor_unit)?;
    let interest = match input.interest_amount {
        Some(ref s) if !s.trim().is_empty() => parse_money(s, &raw.currency, minor_unit)?,
        _ => crate::domain::money::Money::new(0, raw.currency.clone(), minor_unit)?,
    };
    let fee = match input.fee_amount {
        Some(ref s) if !s.trim().is_empty() => parse_money(s, &raw.currency, minor_unit)?,
        _ => crate::domain::money::Money::new(0, raw.currency.clone(), minor_unit)?,
    };

    if principal.amount_minor < 0 || interest.amount_minor < 0 || fee.amount_minor < 0 {
        return Err(AppError::validation(
            "Principal, interest, and fee amounts cannot be negative",
        ));
    }
    let total_minor = principal
        .amount_minor
        .saturating_add(interest.amount_minor)
        .saturating_add(fee.amount_minor);
    if total_minor <= 0 {
        return Err(AppError::validation(
            "Repayment total must be greater than zero",
        ));
    }

    let outstanding = (-postings_balance(conn, &raw.ledger_account_id, None)?).max(0);
    if principal.amount_minor > outstanding {
        return Err(AppError::validation_field(
            "principal_amount",
            format!(
                "Principal payment ({}) exceeds outstanding principal ({})",
                format_money(principal.amount_minor, minor_unit),
                format_money(outstanding, minor_unit)
            ),
        ));
    }

    let (acct_name, acct_nature, acct_curr, acct_arch, allows_neg): (
        String,
        String,
        String,
        bool,
        bool,
    ) = conn
        .query_row(
            "SELECT name, nature, currency_code, is_archived, allows_negative_balance
             FROM account WHERE id = ?1;",
            params![input.paying_account_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get::<_, i64>(3)? != 0,
                    r.get::<_, i64>(4)? != 0,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("Paying account not found".into()))?;
    if acct_arch {
        return Err(AppError::Conflict(
            "Cannot pay from an archived account".into(),
        ));
    }
    if acct_curr != raw.currency {
        return Err(AppError::validation_field(
            "paying_account_id",
            format!(
                "Paying account currency ({acct_curr}) must match liability currency ({})",
                raw.currency
            ),
        ));
    }

    let paid_on = match input.paid_on {
        Some(ref s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("paid_on", "Expected YYYY-MM-DD"))?,
        _ => today,
    };

    let tx_id = uuid::Uuid::new_v4().to_string();
    let repayment_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let paid_on_str = paid_on.format("%Y-%m-%d").to_string();

    let tx = conn.transaction()?;

    let paying_ledger_id = get_or_create_account_ledger_account(
        &tx,
        &input.paying_account_id,
        &acct_nature,
        &acct_name,
        &raw.currency,
    )?;

    let is_lend = raw.direction == "lend";
    if acct_nature == "asset" && !allows_neg && !is_lend {
        let acct_bal = postings_balance(&tx, &paying_ledger_id, None)?;
        if acct_bal - total_minor < 0 {
            return Err(AppError::Conflict(format!(
                "Insufficient funds in '{acct_name}': available {}, required {}",
                format_money(acct_bal, minor_unit),
                format_money(total_minor, minor_unit)
            )));
        }
    }

    let tx_title = if is_lend {
        format!("Money Returned: {}", raw.name)
    } else {
        format!("Debt Repayment: {}", raw.name)
    };

    tx.execute(
        "INSERT INTO txn_transaction (
            id, account_id, currency_code, transaction_type, status, amount_minor,
            occurred_on, title, description, notes, merchant, category_id, necessity,
            is_split, version, current_journal_entry_id, counterparty_transaction_id,
            is_archived, archived_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, 'debt_repayment', 'completed', ?4, ?5, ?6, ?7, NULL, ?8, NULL, NULL, 0, 1, NULL, NULL, 0, NULL, ?9, ?9);",
        params![
            tx_id,
            input.paying_account_id,
            raw.currency,
            total_minor,
            paid_on_str,
            tx_title,
            input.note,
            raw.lender,
            now
        ],
    )?;

    let mut postings = Vec::new();
    if is_lend {
        let eq_id = get_system_ledger_account_id(&tx, "equity:opening_balance", &raw.currency)?;
        let cash_delta = principal
            .amount_minor
            .saturating_add(interest.amount_minor)
            .saturating_sub(fee.amount_minor);
        postings.push(PostingSpec {
            ledger_account_id: paying_ledger_id,
            currency_code: raw.currency.clone(),
            amount_minor: cash_delta,
            memo: Some(format!("Money returned from {}", raw.name)),
        });
        if principal.amount_minor > 0 {
            postings.push(PostingSpec {
                ledger_account_id: raw.ledger_account_id.clone(),
                currency_code: raw.currency.clone(),
                amount_minor: principal.amount_minor,
                memo: Some("Principal returned".to_string()),
            });
        }
        let eq_offset =
            (principal.amount_minor.saturating_mul(2)).saturating_add(interest.amount_minor);
        if eq_offset > 0 {
            postings.push(PostingSpec {
                ledger_account_id: eq_id,
                currency_code: raw.currency.clone(),
                amount_minor: -eq_offset,
                memo: Some(format!("Offset lending return for {}", raw.name)),
            });
        }
        if fee.amount_minor > 0 {
            let (_, fee_ledger) =
                get_system_expense_category_and_ledger(&tx, "Bank Fees", &raw.currency)?;
            postings.push(PostingSpec {
                ledger_account_id: fee_ledger,
                currency_code: raw.currency.clone(),
                amount_minor: fee.amount_minor,
                memo: Some(format!("Fee on {}", raw.name)),
            });
        }
    } else {
        postings.push(PostingSpec {
            ledger_account_id: paying_ledger_id,
            currency_code: raw.currency.clone(),
            amount_minor: -total_minor,
            memo: Some(format!("Debt payment for {}", raw.name)),
        });
        if principal.amount_minor > 0 {
            postings.push(PostingSpec {
                ledger_account_id: raw.ledger_account_id.clone(),
                currency_code: raw.currency.clone(),
                amount_minor: principal.amount_minor,
                memo: Some("Principal reduction".to_string()),
            });
        }
        if interest.amount_minor > 0 {
            let (_, interest_ledger) =
                get_system_expense_category_and_ledger(&tx, "Interest", &raw.currency)?;
            postings.push(PostingSpec {
                ledger_account_id: interest_ledger,
                currency_code: raw.currency.clone(),
                amount_minor: interest.amount_minor,
                memo: Some(format!("Interest on {}", raw.name)),
            });
        }
        if fee.amount_minor > 0 {
            let (_, fee_ledger) =
                get_system_expense_category_and_ledger(&tx, "Bank Fees", &raw.currency)?;
            postings.push(PostingSpec {
                ledger_account_id: fee_ledger,
                currency_code: raw.currency.clone(),
                amount_minor: fee.amount_minor,
                memo: Some(format!("Fee on {}", raw.name)),
            });
        }
    }

    let je = post_entry(
        &tx,
        EntrySpec {
            entry_type: "debt_repayment".to_string(),
            status: "posted".to_string(),
            effective_date: paid_on,
            source_type: "transaction".to_string(),
            source_id: Some(tx_id.clone()),
            description: Some(if is_lend {
                format!("Money returned for {}", raw.name)
            } else {
                format!("Debt repayment for {}", raw.name)
            }),
            fx_snapshot: serde_json::json!({}),
            reverses_entry_id: None,
            postings,
        },
    )?;

    tx.execute(
        "UPDATE txn_transaction SET current_journal_entry_id = ?1 WHERE id = ?2;",
        params![je.id, tx_id],
    )?;

    tx.execute(
        "INSERT INTO debt_repayment (
            id, liability_id, transaction_id, principal_minor, interest_minor,
            fee_minor, currency_code, paid_on, note, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
        params![
            repayment_id,
            liability_id,
            tx_id,
            principal.amount_minor,
            interest.amount_minor,
            fee.amount_minor,
            raw.currency,
            paid_on_str,
            input.note,
            now
        ],
    )?;

    let new_outstanding = (-postings_balance(&tx, &raw.ledger_account_id, None)?).max(0);
    if new_outstanding == 0 {
        tx.execute(
            "UPDATE liability SET status = 'paid_off', updated_at = ?1 WHERE id = ?2;",
            params![now, liability_id],
        )?;
    }

    tx.commit()?;

    Ok(DebtRepaymentRecord {
        id: repayment_id,
        liability_id: liability_id.to_string(),
        transaction_id: tx_id,
        principal_amount: format_money(principal.amount_minor, minor_unit),
        principal_minor: principal.amount_minor,
        interest_amount: format_money(interest.amount_minor, minor_unit),
        interest_minor: interest.amount_minor,
        fee_amount: format_money(fee.amount_minor, minor_unit),
        fee_minor: fee.amount_minor,
        total_amount: format_money(total_minor, minor_unit),
        total_amount_minor: total_minor,
        currency: raw.currency,
        paid_on: paid_on_str,
        note: input.note,
        created_at: now,
    })
}

pub fn list_debt_interest(
    conn: &Connection,
    liability_id: &str,
) -> AppResult<Vec<DebtInterestRecord>> {
    let raw = load_raw_liability(conn, liability_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;

    let mut stmt = conn.prepare(
        "SELECT id, liability_id, period_start, period_end, amount_minor,
                rate_used, interest_type, posted_transaction_id, note, created_at
         FROM debt_interest_record
         WHERE liability_id = ?1
         ORDER BY period_end DESC, created_at DESC;",
    )?;
    let rows = stmt
        .query_map(params![liability_id], |r| {
            let amt: i64 = r.get(4)?;
            Ok(DebtInterestRecord {
                id: r.get(0)?,
                liability_id: r.get(1)?,
                period_start: r.get(2)?,
                period_end: r.get(3)?,
                amount: format_money(amt, minor_unit),
                amount_minor: amt,
                rate_used: r.get(5)?,
                interest_type: r.get(6)?,
                posted_transaction_id: r.get(7)?,
                note: r.get(8)?,
                created_at: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn record_accrued_interest(
    conn: &mut Connection,
    liability_id: &str,
    input: RecordAccruedInterestInput,
) -> AppResult<DebtInterestRecord> {
    let raw = load_raw_liability(conn, liability_id)?;
    if raw.is_archived {
        return Err(AppError::Conflict(
            "Cannot accrue interest on an archived liability".into(),
        ));
    }
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;

    let p_start = NaiveDate::parse_from_str(input.period_start.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("period_start", "Expected YYYY-MM-DD"))?;
    let p_end = NaiveDate::parse_from_str(input.period_end.trim(), "%Y-%m-%d")
        .map_err(|_| AppError::validation_field("period_end", "Expected YYYY-MM-DD"))?;
    if p_end < p_start {
        return Err(AppError::validation_field(
            "period_end",
            "period_end must be on or after period_start",
        ));
    }

    let amount_minor = match input.amount {
        Some(ref a) if !a.trim().is_empty() => {
            let m = parse_money(a, &raw.currency, minor_unit)?;
            if m.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "amount",
                    "Accrued interest must be positive",
                ));
            }
            m.amount_minor
        }
        _ => {
            // Compute exact pro-rata simple interest from outstanding principal and annual rate.
            let rate_str = raw.interest_rate.as_deref().ok_or_else(|| {
                AppError::validation(
                    "Provide an explicit interest amount or configure liability interest_rate",
                )
            })?;
            let rate = Decimal::from_str(rate_str)
                .map_err(|_| AppError::Database("Corrupt stored interest_rate".into()))?;
            let outstanding = (-postings_balance(conn, &raw.ledger_account_id, None)?).max(0);
            let days = (p_end - p_start).num_days() + 1;
            let computed = (Decimal::from(outstanding)
                * (rate / Decimal::from(100))
                * (Decimal::from(days) / Decimal::from(365)))
            .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero)
            .to_i64()
            .unwrap_or(0);
            if computed <= 0 {
                return Err(AppError::validation(
                    "Computed accrued interest rounded to zero; supply an explicit amount",
                ));
            }
            computed
        }
    };

    let interest_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let p_start_s = p_start.format("%Y-%m-%d").to_string();
    let p_end_s = p_end.format("%Y-%m-%d").to_string();

    let tx = conn.transaction()?;
    let (cat_id, interest_ledger) =
        get_system_expense_category_and_ledger(&tx, "Interest", &raw.currency)?;

    let posted_tx_id = if let Some(ref linked_acct_id) = raw.linked_account_id {
        let tx_id = uuid::Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO txn_transaction (
                id, account_id, currency_code, transaction_type, status, amount_minor,
                occurred_on, title, description, notes, merchant, category_id, necessity,
                is_split, version, current_journal_entry_id, counterparty_transaction_id,
                is_archived, archived_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 'adjustment', 'completed', ?4, ?5, ?6, ?7, NULL, ?8, ?9, NULL, 0, 1, NULL, NULL, 0, NULL, ?10, ?10);",
            params![
                tx_id,
                linked_acct_id,
                raw.currency,
                amount_minor,
                p_end_s,
                format!("Accrued Interest: {}", raw.name),
                input.note,
                raw.lender,
                cat_id,
                now
            ],
        )?;
        Some(tx_id)
    } else {
        None
    };

    let je = post_entry(
        &tx,
        EntrySpec {
            entry_type: "adjustment".to_string(),
            status: "posted".to_string(),
            effective_date: p_end,
            source_type: if posted_tx_id.is_some() {
                "transaction".to_string()
            } else {
                "debt_interest".to_string()
            },
            source_id: Some(posted_tx_id.clone().unwrap_or_else(|| interest_id.clone())),
            description: Some(format!("Accrued interest on {}", raw.name)),
            fx_snapshot: serde_json::json!({}),
            reverses_entry_id: None,
            postings: vec![
                PostingSpec {
                    ledger_account_id: interest_ledger,
                    currency_code: raw.currency.clone(),
                    amount_minor,
                    memo: Some(format!("Interest accrued ({p_start_s}..{p_end_s})")),
                },
                PostingSpec {
                    ledger_account_id: raw.ledger_account_id.clone(),
                    currency_code: raw.currency.clone(),
                    amount_minor: -amount_minor,
                    memo: Some(format!("Interest capitalized on {}", raw.name)),
                },
            ],
        },
    )?;

    if let Some(ref tx_id) = posted_tx_id {
        tx.execute(
            "UPDATE txn_transaction SET current_journal_entry_id = ?1 WHERE id = ?2;",
            params![je.id, tx_id],
        )?;
    }

    tx.execute(
        "INSERT INTO debt_interest_record (
            id, liability_id, period_start, period_end, amount_minor,
            rate_used, interest_type, posted_transaction_id, note, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10);",
        params![
            interest_id,
            liability_id,
            p_start_s,
            p_end_s,
            amount_minor,
            raw.interest_rate,
            raw.interest_type,
            posted_tx_id,
            input.note,
            now
        ],
    )?;

    if raw.status == "paid_off" {
        tx.execute(
            "UPDATE liability SET status = 'active', updated_at = ?1 WHERE id = ?2;",
            params![now, liability_id],
        )?;
    }

    tx.commit()?;

    Ok(DebtInterestRecord {
        id: interest_id,
        liability_id: liability_id.to_string(),
        period_start: p_start_s,
        period_end: p_end_s,
        amount: format_money(amount_minor, minor_unit),
        amount_minor,
        rate_used: raw.interest_rate,
        interest_type: raw.interest_type,
        posted_transaction_id: posted_tx_id,
        note: input.note,
        created_at: now,
    })
}

/// Deterministic `Decimal` monthly amortization supporting `none`, `simple`, and `compound`
/// interest models (capped at 600 months).
pub fn get_debt_projection(
    conn: &Connection,
    liability_id: &str,
    monthly_payment: Option<&str>,
) -> AppResult<DebtProjection> {
    let raw = load_raw_liability(conn, liability_id)?;
    let minor_unit = get_currency_minor_unit(conn, &raw.currency)?;
    let outstanding = (-postings_balance(conn, &raw.ledger_account_id, None)?).max(0);
    let rate_dec = raw
        .interest_rate
        .as_deref()
        .and_then(|r| Decimal::from_str(r).ok())
        .unwrap_or(Decimal::ZERO);
    let interest_rate_f64 = raw
        .interest_rate
        .as_deref()
        .and_then(|r| r.parse::<f64>().ok());

    let payment_minor = match monthly_payment {
        Some(s) if !s.trim().is_empty() => {
            let m = parse_money(s, &raw.currency, minor_unit)?;
            if m.amount_minor <= 0 {
                return Err(AppError::validation_field(
                    "monthly_payment",
                    "Monthly payment must be greater than zero",
                ));
            }
            Some(m.amount_minor)
        }
        _ => {
            // Infer from most recent repayment if available.
            conn.query_row(
                "SELECT principal_minor + interest_minor
                 FROM debt_repayment
                 WHERE liability_id = ?1
                 ORDER BY paid_on DESC, created_at DESC LIMIT 1;",
                params![liability_id],
                |r| r.get::<_, i64>(0),
            )
            .optional()?
        }
    };

    if outstanding == 0 {
        let ws = get_workspace_context(conn)?;
        let today = today_in_timezone(&ws.timezone)?;
        return Ok(DebtProjection {
            liability_id: raw.id,
            currency: raw.currency,
            outstanding_principal_minor: 0,
            interest_rate: interest_rate_f64,
            monthly_payment_minor: payment_minor,
            estimated_months_to_payoff: Some(0),
            total_interest_minor: Some(0),
            projected_payoff_date: Some(today.format("%Y-%m-%d").to_string()),
        });
    }

    let Some(pmt) = payment_minor else {
        return Ok(DebtProjection {
            liability_id: raw.id,
            currency: raw.currency,
            outstanding_principal_minor: outstanding,
            interest_rate: interest_rate_f64,
            monthly_payment_minor: None,
            estimated_months_to_payoff: None,
            total_interest_minor: None,
            projected_payoff_date: None,
        });
    };

    if pmt <= 0 {
        return Ok(DebtProjection {
            liability_id: raw.id,
            currency: raw.currency,
            outstanding_principal_minor: outstanding,
            interest_rate: interest_rate_f64,
            monthly_payment_minor: Some(pmt),
            estimated_months_to_payoff: None,
            total_interest_minor: None,
            projected_payoff_date: None,
        });
    }

    let monthly_rate = if raw.interest_type == "none" || rate_dec == Decimal::ZERO {
        Decimal::ZERO
    } else {
        (rate_dec / Decimal::from(100)) / Decimal::from(12)
    };

    let mut balance = Decimal::from(outstanding);
    let fixed_simple_interest = (Decimal::from(raw.original_principal_minor) * monthly_rate)
        .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero);
    let payment_dec = Decimal::from(pmt);
    let mut total_interest = Decimal::ZERO;
    let mut months: i64 = 0;

    while balance > Decimal::ZERO && months < 600 {
        let interest_for_month = match raw.interest_type.as_str() {
            "none" => Decimal::ZERO,
            "simple" => fixed_simple_interest,
            _ => (balance * monthly_rate)
                .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero),
        };

        if months == 0 && payment_dec <= interest_for_month && interest_for_month > Decimal::ZERO {
            return Ok(DebtProjection {
                liability_id: raw.id,
                currency: raw.currency,
                outstanding_principal_minor: outstanding,
                interest_rate: interest_rate_f64,
                monthly_payment_minor: Some(pmt),
                estimated_months_to_payoff: None,
                total_interest_minor: None,
                projected_payoff_date: None,
            });
        }

        total_interest += interest_for_month;
        let owed = balance + interest_for_month;
        if payment_dec >= owed {
            balance = Decimal::ZERO;
        } else {
            balance = owed - payment_dec;
        }
        months += 1;
    }

    if balance > Decimal::ZERO {
        return Ok(DebtProjection {
            liability_id: raw.id,
            currency: raw.currency,
            outstanding_principal_minor: outstanding,
            interest_rate: interest_rate_f64,
            monthly_payment_minor: Some(pmt),
            estimated_months_to_payoff: None,
            total_interest_minor: None,
            projected_payoff_date: None,
        });
    }

    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let payoff_date = today + Duration::days(months * 30);

    Ok(DebtProjection {
        liability_id: raw.id,
        currency: raw.currency,
        outstanding_principal_minor: outstanding,
        interest_rate: interest_rate_f64,
        monthly_payment_minor: Some(pmt),
        estimated_months_to_payoff: Some(months),
        total_interest_minor: total_interest.to_i64(),
        projected_payoff_date: Some(payoff_date.format("%Y-%m-%d").to_string()),
    })
}
