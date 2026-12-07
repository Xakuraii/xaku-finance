use std::collections::{BTreeMap, HashMap};

use chrono::{Duration, Utc};
use rusqlite::{params, Connection};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::domain::analytics::{convert_amount_with_rates, get_emergency_fund_status};
use crate::domain::budgets::list_budgets;
use crate::domain::currency::get_currency_minor_unit;
use crate::domain::debts::list_liabilities;
use crate::domain::ledger::reconcile_ledger;
use crate::domain::money::format_money;
use crate::domain::savings::list_savings_goals;
use crate::domain::settings::{get_currency_symbol, get_workspace_context, today_in_timezone};
use crate::errors::AppResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialInsight {
    pub id: String,
    pub category: String, // "spending" | "budget" | "savings" | "debt" | "emergency" | "currency" | "integrity"
    pub severity: String, // "info" | "warning" | "critical"
    pub title: String,
    pub summary: String,
    pub metric_label: String,
    pub metric_value: String,
    pub action_route: String,
    pub generated_at: String,
}

/// Deterministic, 100% offline rule engine inspecting local ledger, budgets, goals, debts,
/// emergency fund, FX coverage, and reconciliation invariants.
pub fn get_insights(conn: &mut Connection) -> AppResult<Vec<FinancialInsight>> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let now = Utc::now().to_rfc3339();
    let target_curr = ws.reporting_currency.clone();
    let target_mu = get_currency_minor_unit(conn, &target_curr)?;
    let symbol = get_currency_symbol(conn, &target_curr)?;
    let mut rates_map = BTreeMap::new();
    let mut insights = Vec::new();

    // 1. Category Spending Spike (trailing 30 days vs prior 90 days 30-day average)
    let cur_start = (today - Duration::days(29)).format("%Y-%m-%d").to_string();
    let prev_start = (today - Duration::days(119)).format("%Y-%m-%d").to_string();
    let prev_end = (today - Duration::days(30)).format("%Y-%m-%d").to_string();
    let today_str = today.format("%Y-%m-%d").to_string();

    let mut cur_stmt = conn.prepare(
        "SELECT c.name, t.currency_code, COALESCE(SUM(t.amount_minor), 0)
         FROM txn_transaction t
         JOIN category c ON c.id = t.category_id
         WHERE t.is_archived = 0 AND t.status = 'completed' AND t.transaction_type = 'expense'
           AND t.is_split = 0 AND t.occurred_on >= ?1 AND t.occurred_on <= ?2
         GROUP BY c.name, t.currency_code;",
    )?;
    let cur_rows = cur_stmt
        .query_map(params![cur_start, today_str], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(cur_stmt);

    let mut cur_by_cat: HashMap<String, i64> = HashMap::new();
    for (cname, curr, amt) in cur_rows {
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &curr, &target_curr, today, &mut rates_map)?
        {
            *cur_by_cat.entry(cname).or_insert(0) += conv;
        }
    }

    let mut prev_stmt = conn.prepare(
        "SELECT c.name, t.currency_code, COALESCE(SUM(t.amount_minor), 0)
         FROM txn_transaction t
         JOIN category c ON c.id = t.category_id
         WHERE t.is_archived = 0 AND t.status = 'completed' AND t.transaction_type = 'expense'
           AND t.is_split = 0 AND t.occurred_on >= ?1 AND t.occurred_on <= ?2
         GROUP BY c.name, t.currency_code;",
    )?;
    let prev_rows = prev_stmt
        .query_map(params![prev_start, prev_end], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(prev_stmt);

    let mut prev_by_cat: HashMap<String, i64> = HashMap::new();
    for (cname, curr, amt) in prev_rows {
        if let Some(conv) =
            convert_amount_with_rates(conn, amt, &curr, &target_curr, today, &mut rates_map)?
        {
            *prev_by_cat.entry(cname).or_insert(0) += conv;
        }
    }

    for (cat_name, cur_amt) in cur_by_cat {
        let prev_total = prev_by_cat.get(&cat_name).copied().unwrap_or(0);
        let prev_monthly_avg = prev_total / 3;
        if prev_monthly_avg > 0 && cur_amt > prev_monthly_avg + (prev_monthly_avg / 4) {
            let pct_increase = ((cur_amt - prev_monthly_avg) * 100) / prev_monthly_avg;
            insights.push(FinancialInsight {
                id: format!("spike:{cat_name}"),
                category: "spending".to_string(),
                severity: "warning".to_string(),
                title: format!("{cat_name} spending rose {pct_increase}%"),
                summary: format!(
                    "Last 30 days totaled {symbol}{} vs a 3-month average of {symbol}{}.",
                    format_money(cur_amt, target_mu),
                    format_money(prev_monthly_avg, target_mu)
                ),
                metric_label: "30-day delta".to_string(),
                metric_value: format!("+{pct_increase}%"),
                action_route: "/transactions".to_string(),
                generated_at: now.clone(),
            });
        }
    }

    // 2. Budget Pace & Overrun Insights
    for b in list_budgets(conn, false)? {
        if let Some(cp) = b.current_period {
            let b_sym =
                get_currency_symbol(conn, &b.currency).unwrap_or_else(|_| b.currency.clone());
            if cp.health_status == "over_budget" {
                insights.push(FinancialInsight {
                    id: format!("budget:over:{}", b.id),
                    category: "budget".to_string(),
                    severity: "critical".to_string(),
                    title: format!("{} is over budget", b.name),
                    summary: format!(
                        "Spent {b_sym}{} out of {b_sym}{} available this period.",
                        cp.spent, cp.total_available
                    ),
                    metric_label: "Utilization".to_string(),
                    metric_value: format!("{:.0}%", cp.spent_percentage),
                    action_route: "/budgets".to_string(),
                    generated_at: now.clone(),
                });
            } else if cp.health_status == "warning" || cp.health_status == "alert" {
                insights.push(FinancialInsight {
                    id: format!("budget:warn:{}", b.id),
                    category: "budget".to_string(),
                    severity: "warning".to_string(),
                    title: format!("{} nearing limit", b.name),
                    summary: format!("{b_sym}{} remaining in the current period.", cp.remaining),
                    metric_label: "Used".to_string(),
                    metric_value: format!("{:.0}%", cp.spent_percentage),
                    action_route: "/budgets".to_string(),
                    generated_at: now.clone(),
                });
            }
        }
    }

    // 3. Savings Goal Pace & Milestones
    for g in list_savings_goals(conn, false)? {
        if g.status == "active" {
            if let Some(ref td_str) = g.target_date {
                if let Ok(td) = chrono::NaiveDate::parse_from_str(td_str, "%Y-%m-%d") {
                    let days = (td - today).num_days();
                    let remaining = (g.target_amount_minor - g.current_amount_minor).max(0);
                    if days > 0 && days <= 30 && remaining > 0 {
                        let g_sym = get_currency_symbol(conn, &g.currency)
                            .unwrap_or_else(|_| g.currency.clone());
                        let mu = get_currency_minor_unit(conn, &g.currency)?;
                        insights.push(FinancialInsight {
                            id: format!("savings:due:{}", g.id),
                            category: "savings".to_string(),
                            severity: "info".to_string(),
                            title: format!("{} due in {days} days", g.name),
                            summary: format!(
                                "{g_sym}{} left to reach target by {td_str}.",
                                format_money(remaining, mu)
                            ),
                            metric_label: "Progress".to_string(),
                            metric_value: format!("{:.0}%", g.progress_percent),
                            action_route: "/savings".to_string(),
                            generated_at: now.clone(),
                        });
                    }
                }
            }
        }
    }

    // 4. Debt Optimization & Upcoming Due Dates
    let mut active_debts = list_liabilities(conn, false)?
        .into_iter()
        .filter(|d| d.status == "active" && d.outstanding_principal_minor > 0)
        .collect::<Vec<_>>();
    active_debts.sort_by(|a, b| {
        let ra = a
            .interest_rate
            .as_deref()
            .and_then(Decimal::from_str_opt)
            .unwrap_or(Decimal::ZERO);
        let rb = b
            .interest_rate
            .as_deref()
            .and_then(Decimal::from_str_opt)
            .unwrap_or(Decimal::ZERO);
        rb.cmp(&ra)
    });
    if let Some(top_debt) = active_debts.first() {
        let has_apr = top_debt
            .interest_rate
            .as_deref()
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0)
            > 0.0;
        if has_apr {
            let d_sym = get_currency_symbol(conn, &top_debt.currency)
                .unwrap_or_else(|_| top_debt.currency.clone());
            insights.push(FinancialInsight {
                id: format!("debt:apr:{}", top_debt.id),
                category: "debt".to_string(),
                severity: "info".to_string(),
                title: format!("Highest-APR debt: {}", top_debt.name),
                summary: format!(
                    "Outstanding {d_sym}{} at {}% APR. Prioritizing extra principal reduces total interest.",
                    top_debt.outstanding_principal,
                    top_debt.interest_rate.as_deref().unwrap_or("0")
                ),
                metric_label: "APR".to_string(),
                metric_value: format!("{}%", top_debt.interest_rate.as_deref().unwrap_or("0")),
                action_route: "/debts".to_string(),
                generated_at: now.clone(),
            });
        }
    }

    // 5. Emergency Fund Coverage
    let ef = get_emergency_fund_status(conn)?;
    if ef.target_amount_minor > 0 && ef.progress_percent < 100.0 {
        let months_covered = if ef.monthly_essential_expense_minor > 0 {
            (Decimal::from(ef.current_savings_minor)
                / Decimal::from(ef.monthly_essential_expense_minor))
            .round_dp(1)
            .to_f64()
            .unwrap_or(0.0)
        } else {
            0.0
        };
        let sev = if ef.progress_percent < 35.0 {
            "warning"
        } else {
            "info"
        };
        insights.push(FinancialInsight {
            id: "emergency:coverage".to_string(),
            category: "emergency".to_string(),
            severity: sev.to_string(),
            title: format!(
                "Emergency fund at {months_covered:.1} of {} months",
                ef.target_months
            ),
            summary: format!(
                "{} remaining to cover {} months of essential expenses.",
                ef.remaining_target, ef.target_months
            ),
            metric_label: "Funded".to_string(),
            metric_value: format!("{:.0}%", ef.progress_percent),
            action_route: "/emergency-fund".to_string(),
            generated_at: now.clone(),
        });
    }

    // 6. Missing FX Rate Warning for Active Multi-Currency Accounts
    let mut acct_curr_stmt = conn.prepare(
        "SELECT DISTINCT currency_code FROM account WHERE is_archived = 0 AND currency_code <> ?1;",
    )?;
    let extra_currs = acct_curr_stmt
        .query_map(params![target_curr], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    drop(acct_curr_stmt);
    for curr in extra_currs {
        if crate::domain::currency::get_exchange_rate(conn, &curr, &target_curr, today)?.is_none() {
            insights.push(FinancialInsight {
                id: format!("fx:missing:{curr}"),
                category: "currency".to_string(),
                severity: "warning".to_string(),
                title: format!("Missing FX rate: {curr} -> {target_curr}"),
                summary: format!(
                    "Add a manual exchange rate in Settings -> Financial so {curr} accounts roll up accurately into {target_curr} reports."
                ),
                metric_label: "Pair".to_string(),
                metric_value: format!("{curr}/{target_curr}"),
                action_route: "/settings".to_string(),
                generated_at: now.clone(),
            });
        }
    }

    // 7. Ledger Integrity Check
    let recon = reconcile_ledger(conn)?;
    if !recon.balanced {
        insights.push(FinancialInsight {
            id: "ledger:drift".to_string(),
            category: "integrity".to_string(),
            severity: "critical".to_string(),
            title: "Ledger reconciliation alert".to_string(),
            summary: recon.drift_details.join("; "),
            metric_label: "Entries".to_string(),
            metric_value: recon.checked_entries.to_string(),
            action_route: "/settings".to_string(),
            generated_at: now,
        });
    }

    Ok(insights)
}

trait DecimalStrOpt {
    fn from_str_opt(s: &str) -> Option<Decimal>;
}
impl DecimalStrOpt for Decimal {
    fn from_str_opt(s: &str) -> Option<Decimal> {
        use std::str::FromStr;
        Decimal::from_str(s.trim()).ok()
    }
}
