use std::collections::{BTreeMap, HashMap};

use chrono::{Datelike, NaiveDate, Utc};
use rusqlite::{params, Connection};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};

use crate::domain::analytics::convert_amount_with_rates;
use crate::domain::budgets::list_budgets;
use crate::domain::currency::get_currency_minor_unit;
use crate::domain::debts::list_liabilities;
use crate::domain::money::format_money;
use crate::domain::periods::{month_end, resolve_period, PeriodKind};
use crate::domain::savings::list_savings_goals;
use crate::domain::settings::{get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ReportParams {
    pub start: Option<String>,
    pub end: Option<String>,
    pub currency: Option<String>,
    pub kind: Option<String>,
    pub granularity: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportPeriod {
    pub start: String,
    pub end: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportRateUsed {
    pub pair: String,
    pub rate: String,
    pub date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportReconciliation {
    pub ledger_income: String,
    pub reported_income: String,
    pub difference: String,
    pub ledger_expense: String,
    pub reported_expense: String,
    pub expense_difference: String,
    pub checked_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportResponse {
    pub report_type: String,
    pub period: ReportPeriod,
    pub currency: String,
    pub totals: HashMap<String, String>,
    pub series: Vec<HashMap<String, String>>,
    pub table: Vec<serde_json::Value>,
    pub rate_policy: String,
    pub rates_used: Vec<ReportRateUsed>,
    pub generated_from: String,
    pub conversion_unavailable: bool,
    pub reconciliation: ReportReconciliation,
}

fn resolve_report_bounds(
    conn: &Connection,
    params: &ReportParams,
) -> AppResult<(NaiveDate, NaiveDate, String, u8)> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let default_range = resolve_period(
        PeriodKind::CalendarMonth,
        &ws.timezone,
        Some(today),
        None,
        None,
        ws.week_start,
    )?;

    let start = match params.start {
        Some(ref s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("start", "Expected YYYY-MM-DD"))?,
        _ => default_range.start,
    };
    let end = match params.end {
        Some(ref s) if !s.trim().is_empty() => NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
            .map_err(|_| AppError::validation_field("end", "Expected YYYY-MM-DD"))?,
        _ => default_range.end,
    };
    if end < start {
        return Err(AppError::validation_field(
            "end",
            "Report end date must be on or after start date",
        ));
    }

    let currency = params
        .currency
        .as_deref()
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let mu = get_currency_minor_unit(conn, &currency)?;
    Ok((start, end, currency, mu))
}

fn convert_grouped_rows(
    conn: &Connection,
    rows: &[(String, i64)],
    target_currency: &str,
    as_of: NaiveDate,
    rates_map: &mut BTreeMap<(String, String), (String, String)>,
    conversion_unavailable: &mut bool,
) -> AppResult<i64> {
    let mut sum: i64 = 0;
    for (src_curr, amt) in rows {
        match convert_amount_with_rates(conn, *amt, src_curr, target_currency, as_of, rates_map)? {
            Some(c) => sum = sum.saturating_add(c),
            None if *amt != 0 => *conversion_unavailable = true,
            None => {}
        }
    }
    Ok(sum)
}

/// Exact reconciliation comparing ledger `income`/`expense` accounts against transaction/fee/interest
/// totals converted identically (fixes Defects #1 & #8).
pub(crate) fn compute_report_reconciliation(
    conn: &Connection,
    start: NaiveDate,
    end: NaiveDate,
    target_currency: &str,
    rates_map: &mut BTreeMap<(String, String), (String, String)>,
    conversion_unavailable: &mut bool,
) -> AppResult<ReportReconciliation> {
    let target_mu = get_currency_minor_unit(conn, target_currency)?;
    let start_s = start.format("%Y-%m-%d").to_string();
    let end_s = end.format("%Y-%m-%d").to_string();

    // 1. Ledger Income & Expense postings grouped by kind + currency in a single scan.
    let mut ledger_stmt = conn.prepare(
        "SELECT la.kind, p.currency_code,
                COALESCE(SUM(CASE WHEN la.kind = 'income' THEN -p.amount_minor ELSE p.amount_minor END), 0)
         FROM posting p
         JOIN journal_entry je ON je.id = p.journal_entry_id
         JOIN ledger_account la ON la.id = p.ledger_account_id
         WHERE la.kind IN ('income', 'expense')
           AND je.status IN ('posted', 'reversed')
           AND je.effective_date >= ?1
           AND je.effective_date <= ?2
         GROUP BY la.kind, p.currency_code;",
    )?;
    let mut ledger_inc_rows = Vec::new();
    let mut ledger_exp_rows = Vec::new();
    for row in ledger_stmt.query_map(params![start_s, end_s], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, i64>(2)?,
        ))
    })? {
        let (kind, curr, amt) = row?;
        if kind == "income" {
            ledger_inc_rows.push((curr, amt));
        } else {
            ledger_exp_rows.push((curr, amt));
        }
    }
    drop(ledger_stmt);

    let ledger_income_minor = convert_grouped_rows(
        conn,
        &ledger_inc_rows,
        target_currency,
        end,
        rates_map,
        conversion_unavailable,
    )?;
    let ledger_expense_minor = convert_grouped_rows(
        conn,
        &ledger_exp_rows,
        target_currency,
        end,
        rates_map,
        conversion_unavailable,
    )?;

    // 2. Reported Income & Expense (single covering scan across completed active txns).
    let mut rep_stmt = conn.prepare(
        "SELECT transaction_type, currency_code, COALESCE(SUM(amount_minor), 0)
         FROM txn_transaction
         WHERE is_archived = 0
           AND status = 'completed'
           AND transaction_type IN ('income', 'expense')
           AND occurred_on >= ?1
           AND occurred_on <= ?2
         GROUP BY transaction_type, currency_code;",
    )?;
    let mut rep_inc_rows = Vec::new();
    let mut rep_exp_rows = Vec::new();
    for row in rep_stmt.query_map(params![start_s, end_s], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, i64>(2)?,
        ))
    })? {
        let (tx_type, curr, amt) = row?;
        if tx_type == "income" {
            rep_inc_rows.push((curr, amt));
        } else {
            rep_exp_rows.push((curr, amt));
        }
    }
    drop(rep_stmt);

    // Include transfer fees posted to expense categories.
    let mut tf_fee_stmt = conn.prepare(
        "SELECT t.currency_code, COALESCE(SUM(tr.conversion_fee_minor + tr.transfer_fee_minor), 0)
         FROM transfer tr
         JOIN txn_transaction t ON t.id = tr.transaction_id
         WHERE t.is_archived = 0
           AND t.status = 'completed'
           AND t.occurred_on >= ?1
           AND t.occurred_on <= ?2
         GROUP BY t.currency_code;",
    )?;
    let tf_fee_rows = tf_fee_stmt
        .query_map(params![start_s, end_s], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(tf_fee_stmt);
    rep_exp_rows.extend(tf_fee_rows);

    // Include debt repayment interest & fees + accrued debt interest.
    let mut dr_fee_stmt = conn.prepare(
        "SELECT dr.currency_code, COALESCE(SUM(dr.interest_minor + dr.fee_minor), 0)
         FROM debt_repayment dr
         JOIN txn_transaction t ON t.id = dr.transaction_id
         WHERE t.is_archived = 0
           AND t.status = 'completed'
           AND dr.paid_on >= ?1
           AND dr.paid_on <= ?2
         GROUP BY dr.currency_code;",
    )?;
    let dr_fee_rows = dr_fee_stmt
        .query_map(params![start_s, end_s], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(dr_fee_stmt);
    rep_exp_rows.extend(dr_fee_rows);

    let mut di_stmt = conn.prepare(
        "SELECT l.currency_code, COALESCE(SUM(di.amount_minor), 0)
         FROM debt_interest_record di
         JOIN liability l ON l.id = di.liability_id
         WHERE di.period_end >= ?1
           AND di.period_end <= ?2
         GROUP BY l.currency_code;",
    )?;
    let di_rows = di_stmt
        .query_map(params![start_s, end_s], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(di_stmt);
    rep_exp_rows.extend(di_rows);

    let reported_income_minor = convert_grouped_rows(
        conn,
        &rep_inc_rows,
        target_currency,
        end,
        rates_map,
        conversion_unavailable,
    )?;
    let reported_expense_minor = convert_grouped_rows(
        conn,
        &rep_exp_rows,
        target_currency,
        end,
        rates_map,
        conversion_unavailable,
    )?;

    let inc_diff = ledger_income_minor - reported_income_minor;
    let exp_diff = ledger_expense_minor - reported_expense_minor;

    Ok(ReportReconciliation {
        ledger_income: format_money(ledger_income_minor, target_mu),
        reported_income: format_money(reported_income_minor, target_mu),
        difference: format_money(inc_diff, target_mu),
        ledger_expense: format_money(ledger_expense_minor, target_mu),
        reported_expense: format_money(reported_expense_minor, target_mu),
        expense_difference: format_money(exp_diff, target_mu),
        checked_at: Utc::now().to_rfc3339(),
    })
}

fn to_rates_used(rates_map: &BTreeMap<(String, String), (String, String)>) -> Vec<ReportRateUsed> {
    rates_map
        .iter()
        .map(|((b, q), (rate, date))| ReportRateUsed {
            pair: format!("{b}/{q}"),
            rate: rate.clone(),
            date: date.clone(),
        })
        .collect()
}

/// Transaction-type specific summary report (`income` or `expense`) returning distinct
/// KPIs, daily/monthly series, and category breakdown table.
fn build_tx_kind_report(
    conn: &Connection,
    params: &ReportParams,
    tx_kind: &str,
    include_reconciliation: bool,
) -> AppResult<ReportResponse> {
    let (start, end, target_currency, target_mu) = resolve_report_bounds(conn, params)?;
    let start_s = start.format("%Y-%m-%d").to_string();
    let end_s = end.format("%Y-%m-%d").to_string();
    let mut rates_map = BTreeMap::new();
    let mut conversion_unavailable = false;

    // Fetch per-day currency buckets for series + totals.
    let mut day_stmt = conn.prepare(
        "SELECT occurred_on, currency_code, SUM(amount_minor), COUNT(*)
         FROM txn_transaction
         WHERE is_archived = 0
           AND status = 'completed'
           AND transaction_type = ?1
           AND occurred_on >= ?2
           AND occurred_on <= ?3
         GROUP BY occurred_on, currency_code
         ORDER BY occurred_on ASC;",
    )?;
    let day_rows = day_stmt
        .query_map(params![tx_kind, start_s, end_s], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(day_stmt);

    let mut by_period: BTreeMap<String, i64> = BTreeMap::new();
    let mut total_minor: i64 = 0;
    let mut tx_count: i64 = 0;

    let monthly_bucket = (end - start).num_days() > 45;
    for (occ, curr, amt, cnt) in day_rows {
        tx_count += cnt;
        let bucket = if monthly_bucket {
            occ.get(0..7).unwrap_or(&occ).to_string()
        } else {
            occ
        };
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &curr, &target_currency, end, &mut rates_map)?
        {
            total_minor = total_minor.saturating_add(conv);
            *by_period.entry(bucket).or_insert(0) += conv;
        } else if amt != 0 {
            conversion_unavailable = true;
        }
    }

    let series: Vec<HashMap<String, String>> = by_period
        .into_iter()
        .map(|(date, amt)| {
            let mut m = HashMap::new();
            m.insert("date".to_string(), date);
            m.insert("amount".to_string(), format_money(amt, target_mu));
            m.insert(tx_kind.to_string(), format_money(amt, target_mu));
            m
        })
        .collect();

    // Category breakdown (including splits).
    let mut cat_stmt = conn.prepare(
        "SELECT COALESCE(c.id, 'uncategorized') AS cid,
                COALESCE(c.name, 'Uncategorized') AS cname,
                t.currency_code,
                SUM(amt) AS total_amt,
                COUNT(*) AS cnt
         FROM (
            SELECT t.category_id, t.currency_code, t.amount_minor AS amt
            FROM txn_transaction t
            WHERE t.is_archived = 0 AND t.status = 'completed'
              AND t.transaction_type = ?1 AND t.is_split = 0
              AND t.occurred_on >= ?2 AND t.occurred_on <= ?3
            UNION ALL
            SELECT s.category_id, t.currency_code, s.amount_minor AS amt
            FROM txn_transaction_split s
            JOIN txn_transaction t ON t.id = s.transaction_id
            WHERE t.is_archived = 0 AND t.status = 'completed'
              AND t.transaction_type = ?1 AND t.is_split = 1
              AND t.occurred_on >= ?2 AND t.occurred_on <= ?3
         ) t
         LEFT JOIN category c ON c.id = t.category_id
         GROUP BY cid, cname, t.currency_code;",
    )?;
    let cat_rows = cat_stmt
        .query_map(params![tx_kind, start_s, end_s], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, i64>(4)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(cat_stmt);

    let mut cat_agg: HashMap<String, (String, i64, i64)> = HashMap::new();
    for (cid, cname, curr, amt, cnt) in cat_rows {
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &curr, &target_currency, end, &mut rates_map)?
        {
            let entry = cat_agg.entry(cid).or_insert_with(|| (cname, 0, 0));
            entry.1 = entry.1.saturating_add(conv);
            entry.2 += cnt;
        } else if amt != 0 {
            conversion_unavailable = true;
        }
    }

    let mut cat_vec: Vec<(String, String, i64, i64)> = cat_agg
        .into_iter()
        .map(|(cid, (name, amt, cnt))| (cid, name, amt, cnt))
        .collect();
    cat_vec.sort_by_key(|a| std::cmp::Reverse(a.2));

    let table: Vec<serde_json::Value> = cat_vec
        .into_iter()
        .map(|(cid, name, amt, cnt)| {
            let pct = if total_minor > 0 {
                (Decimal::from(amt) * Decimal::from(100) / Decimal::from(total_minor))
                    .round_dp(2)
                    .to_string()
                    .parse::<f64>()
                    .unwrap_or(0.0)
            } else {
                0.0
            };
            serde_json::json!({
                "category_id": cid,
                "category_name": name,
                "kind": tx_kind,
                "amount_minor": amt,
                "amount": format_money(amt, target_mu),
                "percentage": pct,
                "count": cnt,
            })
        })
        .collect();

    let avg_minor = if tx_count > 0 {
        (Decimal::from(total_minor) / Decimal::from(tx_count))
            .round_dp_with_strategy(0, RoundingStrategy::MidpointAwayFromZero)
            .to_i64()
            .unwrap_or(0)
    } else {
        0
    };

    let mut totals = HashMap::new();
    totals.insert(
        format!("total_{tx_kind}"),
        format_money(total_minor, target_mu),
    );
    totals.insert("total".to_string(), format_money(total_minor, target_mu));
    totals.insert("average".to_string(), format_money(avg_minor, target_mu));
    totals.insert("transaction_count".to_string(), tx_count.to_string());

    let reconciliation = if include_reconciliation {
        compute_report_reconciliation(
            conn,
            start,
            end,
            &target_currency,
            &mut rates_map,
            &mut conversion_unavailable,
        )?
    } else {
        ReportReconciliation {
            ledger_income: format_money(0, target_mu),
            reported_income: format_money(0, target_mu),
            difference: format_money(0, target_mu),
            ledger_expense: format_money(0, target_mu),
            reported_expense: format_money(0, target_mu),
            expense_difference: format_money(0, target_mu),
            checked_at: Utc::now().to_rfc3339(),
        }
    };

    Ok(ReportResponse {
        report_type: tx_kind.to_string(),
        period: ReportPeriod {
            start: start_s,
            end: end_s,
        },
        currency: target_currency,
        totals,
        series,
        table,
        rate_policy: "period_end".to_string(),
        rates_used: to_rates_used(&rates_map),
        generated_from: "ledger".to_string(),
        conversion_unavailable,
        reconciliation,
    })
}

pub fn get_income_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    build_tx_kind_report(conn, params, "income", true)
}

pub fn get_expense_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    build_tx_kind_report(conn, params, "expense", true)
}

pub fn get_category_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    get_category_report_with_options(conn, params, true)
}

pub(crate) fn get_category_report_with_options(
    conn: &Connection,
    params: &ReportParams,
    include_reconciliation: bool,
) -> AppResult<ReportResponse> {
    let kind = params.kind.as_deref().unwrap_or("expense");
    if !matches!(kind, "expense" | "income") {
        return Err(AppError::validation_field(
            "kind",
            "Category report kind must be 'expense' or 'income'",
        ));
    }
    let mut rep = build_tx_kind_report(conn, params, kind, include_reconciliation)?;
    rep.report_type = "categories".to_string();
    Ok(rep)
}

pub fn get_cash_flow_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    get_cash_flow_report_with_options(conn, params, true)
}

pub(crate) fn get_cash_flow_report_with_options(
    conn: &Connection,
    params: &ReportParams,
    include_reconciliation: bool,
) -> AppResult<ReportResponse> {
    let (start, end, target_currency, target_mu) = resolve_report_bounds(conn, params)?;
    let start_s = start.format("%Y-%m-%d").to_string();
    let end_s = end.format("%Y-%m-%d").to_string();
    let mut rates_map = BTreeMap::new();
    let mut conversion_unavailable = false;

    let mut stmt = conn.prepare(
        "SELECT occurred_on, transaction_type, currency_code, SUM(amount_minor)
         FROM txn_transaction
         WHERE is_archived = 0
           AND status = 'completed'
           AND transaction_type IN ('income', 'expense')
           AND occurred_on >= ?1
           AND occurred_on <= ?2
         GROUP BY occurred_on, transaction_type, currency_code
         ORDER BY occurred_on ASC;",
    )?;
    let rows = stmt
        .query_map(params![start_s, end_s], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(stmt);

    let monthly_bucket = (end - start).num_days() > 45;
    let mut buckets: BTreeMap<String, (i64, i64)> = BTreeMap::new();
    let mut total_inflow: i64 = 0;
    let mut total_outflow: i64 = 0;

    for (occ, ttype, curr, amt) in rows {
        let key = if monthly_bucket {
            occ.get(0..7).unwrap_or(&occ).to_string()
        } else {
            occ
        };
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &curr, &target_currency, end, &mut rates_map)?
        {
            let entry = buckets.entry(key).or_insert((0, 0));
            if ttype == "income" {
                entry.0 = entry.0.saturating_add(conv);
                total_inflow = total_inflow.saturating_add(conv);
            } else {
                entry.1 = entry.1.saturating_add(conv);
                total_outflow = total_outflow.saturating_add(conv);
            }
        } else if amt != 0 {
            conversion_unavailable = true;
        }
    }

    let net_minor = total_inflow - total_outflow;
    let savings_rate = if total_inflow > 0 {
        (Decimal::from(net_minor) * Decimal::from(100) / Decimal::from(total_inflow))
            .round_dp(2)
            .to_string()
    } else {
        "0.00".to_string()
    };

    let mut series = Vec::new();
    let mut table = Vec::new();
    for (period_key, (inf, out)) in buckets {
        let net = inf - out;
        let mut s = HashMap::new();
        s.insert("date".to_string(), period_key.clone());
        s.insert("inflow".to_string(), format_money(inf, target_mu));
        s.insert("outflow".to_string(), format_money(out, target_mu));
        s.insert("net".to_string(), format_money(net, target_mu));
        series.push(s);

        table.push(serde_json::json!({
            "period": period_key,
            "inflow": format_money(inf, target_mu),
            "outflow": format_money(out, target_mu),
            "net_cash_flow": format_money(net, target_mu),
            "inflow_minor": inf,
            "outflow_minor": out,
            "net_minor": net,
        }));
    }

    let mut totals = HashMap::new();
    totals.insert("inflows".to_string(), format_money(total_inflow, target_mu));
    totals.insert(
        "outflows".to_string(),
        format_money(total_outflow, target_mu),
    );
    totals.insert(
        "net_cash_flow".to_string(),
        format_money(net_minor, target_mu),
    );
    totals.insert("savings_rate".to_string(), savings_rate);

    let reconciliation = if include_reconciliation {
        compute_report_reconciliation(
            conn,
            start,
            end,
            &target_currency,
            &mut rates_map,
            &mut conversion_unavailable,
        )?
    } else {
        ReportReconciliation {
            ledger_income: format_money(0, target_mu),
            reported_income: format_money(0, target_mu),
            difference: format_money(0, target_mu),
            ledger_expense: format_money(0, target_mu),
            reported_expense: format_money(0, target_mu),
            expense_difference: format_money(0, target_mu),
            checked_at: Utc::now().to_rfc3339(),
        }
    };

    Ok(ReportResponse {
        report_type: "cashflow".to_string(),
        period: ReportPeriod {
            start: start_s,
            end: end_s,
        },
        currency: target_currency,
        totals,
        series,
        table,
        rate_policy: "period_end".to_string(),
        rates_used: to_rates_used(&rates_map),
        generated_from: "ledger".to_string(),
        conversion_unavailable,
        reconciliation,
    })
}

pub fn get_trends_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    // Default to trailing 6 full months if start/end omitted.
    let mut effective_params = params.clone();
    if effective_params.start.is_none() && effective_params.end.is_none() {
        let start_m = today - chrono::Duration::days(180);
        let first = NaiveDate::from_ymd_opt(start_m.year(), start_m.month(), 1)
            .ok_or_else(|| AppError::Internal("Invalid trends start date".into()))?;
        let end_d = month_end(today.year(), today.month())?;
        effective_params.start = Some(first.format("%Y-%m-%d").to_string());
        effective_params.end = Some(end_d.format("%Y-%m-%d").to_string());
    }
    let mut rep = get_cash_flow_report(conn, &effective_params)?;
    rep.report_type = "trends".to_string();
    Ok(rep)
}

pub fn get_budget_report(
    conn: &mut Connection,
    params: &ReportParams,
) -> AppResult<ReportResponse> {
    let (start, end, target_currency, target_mu) = resolve_report_bounds(conn, params)?;
    let budgets = list_budgets(conn, false)?;
    let mut rates_map = BTreeMap::new();
    let mut conversion_unavailable = false;

    let mut total_budgeted: i64 = 0;
    let mut total_spent: i64 = 0;
    let mut table = Vec::new();
    let mut series = Vec::new();

    for b in budgets {
        let Some(cp) = b.current_period else {
            continue;
        };
        let avail_opt = convert_amount_with_rates(
            conn,
            cp.total_available_minor,
            &b.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        let spent_opt = convert_amount_with_rates(
            conn,
            cp.spent_minor,
            &b.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;

        if let (Some(avail), Some(spent)) = (avail_opt, spent_opt) {
            total_budgeted = total_budgeted.saturating_add(avail);
            total_spent = total_spent.saturating_add(spent);
            let rem = avail - spent;
            table.push(serde_json::json!({
                "budget_id": b.id,
                "name": b.name,
                "category_name": b.category.name,
                "budgeted": format_money(avail, target_mu),
                "spent": format_money(spent, target_mu),
                "remaining": format_money(rem, target_mu),
                "spent_percentage": cp.spent_percentage,
                "health_status": cp.health_status,
            }));
            let mut s = HashMap::new();
            s.insert("name".to_string(), b.name);
            s.insert("budgeted".to_string(), format_money(avail, target_mu));
            s.insert("spent".to_string(), format_money(spent, target_mu));
            series.push(s);
        } else {
            conversion_unavailable = true;
        }
    }

    let mut totals = HashMap::new();
    totals.insert(
        "total_budgeted".to_string(),
        format_money(total_budgeted, target_mu),
    );
    totals.insert(
        "total_spent".to_string(),
        format_money(total_spent, target_mu),
    );
    totals.insert(
        "total_remaining".to_string(),
        format_money(total_budgeted - total_spent, target_mu),
    );

    let reconciliation = compute_report_reconciliation(
        conn,
        start,
        end,
        &target_currency,
        &mut rates_map,
        &mut conversion_unavailable,
    )?;

    Ok(ReportResponse {
        report_type: "budgets".to_string(),
        period: ReportPeriod {
            start: start.format("%Y-%m-%d").to_string(),
            end: end.format("%Y-%m-%d").to_string(),
        },
        currency: target_currency,
        totals,
        series,
        table,
        rate_policy: "period_end".to_string(),
        rates_used: to_rates_used(&rates_map),
        generated_from: "ledger".to_string(),
        conversion_unavailable,
        reconciliation,
    })
}

pub fn get_savings_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    let (start, end, target_currency, target_mu) = resolve_report_bounds(conn, params)?;
    let goals = list_savings_goals(conn, false)?;
    let mut rates_map = BTreeMap::new();
    let mut conversion_unavailable = false;

    let mut total_target: i64 = 0;
    let mut total_saved: i64 = 0;
    let mut table = Vec::new();
    let mut series = Vec::new();

    for g in goals {
        let target_opt = convert_amount_with_rates(
            conn,
            g.target_amount_minor,
            &g.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        let saved_opt = convert_amount_with_rates(
            conn,
            g.current_amount_minor,
            &g.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        if let (Some(t), Some(s)) = (target_opt, saved_opt) {
            total_target = total_target.saturating_add(t);
            total_saved = total_saved.saturating_add(s);
            table.push(serde_json::json!({
                "goal_id": g.id,
                "name": g.name,
                "strategy": g.strategy,
                "status": g.status,
                "target": format_money(t, target_mu),
                "saved": format_money(s, target_mu),
                "progress_percent": g.progress_percent,
                "target_date": g.target_date,
            }));
            let mut m = HashMap::new();
            m.insert("name".to_string(), g.name);
            m.insert("saved".to_string(), format_money(s, target_mu));
            m.insert("target".to_string(), format_money(t, target_mu));
            series.push(m);
        } else {
            conversion_unavailable = true;
        }
    }

    let mut totals = HashMap::new();
    totals.insert(
        "total_target".to_string(),
        format_money(total_target, target_mu),
    );
    totals.insert(
        "total_saved".to_string(),
        format_money(total_saved, target_mu),
    );
    totals.insert(
        "remaining".to_string(),
        format_money((total_target - total_saved).max(0), target_mu),
    );

    let reconciliation = compute_report_reconciliation(
        conn,
        start,
        end,
        &target_currency,
        &mut rates_map,
        &mut conversion_unavailable,
    )?;

    Ok(ReportResponse {
        report_type: "savings".to_string(),
        period: ReportPeriod {
            start: start.format("%Y-%m-%d").to_string(),
            end: end.format("%Y-%m-%d").to_string(),
        },
        currency: target_currency,
        totals,
        series,
        table,
        rate_policy: "period_end".to_string(),
        rates_used: to_rates_used(&rates_map),
        generated_from: "ledger".to_string(),
        conversion_unavailable,
        reconciliation,
    })
}

pub fn get_debt_report(conn: &Connection, params: &ReportParams) -> AppResult<ReportResponse> {
    let (start, end, target_currency, target_mu) = resolve_report_bounds(conn, params)?;
    let liabs = list_liabilities(conn, false)?;
    let mut rates_map = BTreeMap::new();
    let mut conversion_unavailable = false;

    let mut total_original: i64 = 0;
    let mut total_outstanding: i64 = 0;
    let mut total_paid: i64 = 0;
    let mut table = Vec::new();
    let mut series = Vec::new();

    for l in liabs {
        let orig_opt = convert_amount_with_rates(
            conn,
            l.original_principal_minor,
            &l.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        let out_opt = convert_amount_with_rates(
            conn,
            l.outstanding_principal_minor,
            &l.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        let paid_opt = convert_amount_with_rates(
            conn,
            l.paid_principal_minor,
            &l.currency,
            &target_currency,
            end,
            &mut rates_map,
        )?;
        if let (Some(orig), Some(out), Some(paid)) = (orig_opt, out_opt, paid_opt) {
            total_original = total_original.saturating_add(orig);
            total_outstanding = total_outstanding.saturating_add(out);
            total_paid = total_paid.saturating_add(paid);
            table.push(serde_json::json!({
                "liability_id": l.id,
                "name": l.name,
                "liability_type": l.liability_type,
                "status": l.status,
                "original_principal": format_money(orig, target_mu),
                "outstanding_principal": format_money(out, target_mu),
                "paid_principal": format_money(paid, target_mu),
                "interest_rate": l.interest_rate,
                "progress_percent": l.progress_percent,
            }));
            let mut m = HashMap::new();
            m.insert("name".to_string(), l.name);
            m.insert("outstanding".to_string(), format_money(out, target_mu));
            m.insert("paid".to_string(), format_money(paid, target_mu));
            series.push(m);
        } else {
            conversion_unavailable = true;
        }
    }

    let mut totals = HashMap::new();
    totals.insert(
        "total_original".to_string(),
        format_money(total_original, target_mu),
    );
    totals.insert(
        "total_outstanding".to_string(),
        format_money(total_outstanding, target_mu),
    );
    totals.insert(
        "total_paid".to_string(),
        format_money(total_paid, target_mu),
    );

    let reconciliation = compute_report_reconciliation(
        conn,
        start,
        end,
        &target_currency,
        &mut rates_map,
        &mut conversion_unavailable,
    )?;

    Ok(ReportResponse {
        report_type: "debts".to_string(),
        period: ReportPeriod {
            start: start.format("%Y-%m-%d").to_string(),
            end: end.format("%Y-%m-%d").to_string(),
        },
        currency: target_currency,
        totals,
        series,
        table,
        rate_policy: "period_end".to_string(),
        rates_used: to_rates_used(&rates_map),
        generated_from: "ledger".to_string(),
        conversion_unavailable,
        reconciliation,
    })
}
