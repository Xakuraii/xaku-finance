use std::collections::BTreeMap;

use chrono::{Datelike, Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::domain::accounts::list_accounts;
use crate::domain::analytics::{
    convert_amount_with_rates, get_daily_allowance, get_net_worth, get_safe_to_spend,
    NetWorthBreakdownItem, NetWorthChange,
};
use crate::domain::budgets::list_budgets;
use crate::domain::currency::get_currency_minor_unit;
use crate::domain::insights::{get_insights, FinancialInsight};
use crate::domain::money::format_money;
use crate::domain::periods::{resolve_period, DateRange, PeriodKind};
use crate::domain::reports::{
    get_cash_flow_report_with_options, get_category_report_with_options, ReportParams,
};
use crate::domain::savings::list_savings_goals;
use crate::domain::settings::{get_workspace_context, today_in_timezone};
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetLayoutItem {
    pub key: String,
    pub title: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct DashboardParams {
    pub period: Option<String>,
    pub start: Option<String>,
    pub end: Option<String>,
    pub currency: Option<String>,
    pub as_of: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardBalanceItem {
    pub currency: String,
    pub total: String,
    pub total_minor: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardRateUsed {
    pub pair: String,
    pub rate: String,
    pub date: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardConvertedTotal {
    pub amount: String,
    pub currency: String,
    pub rate_policy: String,
    pub conversion_unavailable: bool,
    pub rates_used: Vec<DashboardRateUsed>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardNetWorthSummary {
    pub amount: String,
    pub currency: String,
    pub assets: String,
    pub liabilities: String,
    pub conversion_unavailable: bool,
    pub change: Option<NetWorthChange>,
    pub breakdown: DashboardNetWorthBreakdown,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardNetWorthBreakdown {
    pub assets: Vec<NetWorthBreakdownItem>,
    pub liabilities: Vec<NetWorthBreakdownItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardSafeToSpend {
    pub display: String,
    pub raw: String,
    pub is_negative: bool,
    pub currency: String,
    pub components: DashboardSafeToSpendComponents,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardSafeToSpendComponents {
    pub spendable_cash: String,
    pub pending_outflows: String,
    pub reserved_obligations: String,
    pub planned_savings: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardDailyAllowance {
    pub allowance: String,
    pub remaining_days: i64,
    pub flexible_remaining: String,
    pub currency: String,
    pub state: String,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardCashFlow {
    pub inflows: String,
    pub outflows: String,
    pub net_cash_flow: String,
    pub table: Vec<DashboardCashFlowRow>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardCashFlowRow {
    pub item: String,
    pub amount: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardBudgetOverviewItem {
    pub id: String,
    pub name: String,
    pub category_name: Option<String>,
    pub spent: String,
    pub base: String,
    pub remaining: String,
    pub percent_used: f64,
    pub is_over_budget: bool,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardBudgetOverview {
    pub state: String,
    pub reason: Option<String>,
    pub items: Vec<DashboardBudgetOverviewItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardSavingsGoalItem {
    pub id: String,
    pub name: String,
    pub target: String,
    pub contributed: String,
    pub progress_percent: f64,
    pub target_date: Option<String>,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardSavingsProgress {
    pub state: String,
    pub reason: Option<String>,
    pub items: Vec<DashboardSavingsGoalItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardRecentTxItem {
    pub id: String,
    pub title: String,
    pub amount: String,
    pub amount_minor: i64,
    pub transaction_type: String,
    pub currency: String,
    pub account_name: Option<String>,
    pub category_name: Option<String>,
    pub occurred_on: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardRecentTransactions {
    pub state: String,
    pub reason: Option<String>,
    pub items: Vec<DashboardRecentTxItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardCategorySpendItem {
    pub category_name: String,
    pub amount: String,
    pub percentage: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardSpendingByCategory {
    pub state: String,
    pub reason: Option<String>,
    pub categories: Vec<DashboardCategorySpendItem>,
    pub total_spending: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardPeriod {
    pub start: String,
    pub end: String,
    pub timezone: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardMoneyBucket {
    pub usd: String,
    pub usd_minor: i64,
    pub khr: String,
    pub khr_minor: i64,
    pub accounts_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardMoneyBreakdown {
    pub bank_phone: DashboardMoneyBucket,
    pub bank_card: DashboardMoneyBucket,
    pub bank_total: DashboardMoneyBucket,
    pub cash_manual: DashboardMoneyBucket,
    pub other: DashboardMoneyBucket,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardResponse {
    pub period: DashboardPeriod,
    pub widget_order: Vec<String>,
    pub currency: String,
    pub balances: Vec<DashboardBalanceItem>,
    pub money_breakdown: DashboardMoneyBreakdown,
    pub converted_total: DashboardConvertedTotal,
    pub net_worth: DashboardNetWorthSummary,
    pub safe_to_spend: DashboardSafeToSpend,
    pub daily_allowance: DashboardDailyAllowance,
    pub cash_flow: DashboardCashFlow,
    pub budget_overview: DashboardBudgetOverview,
    pub savings_progress: DashboardSavingsProgress,
    pub recent_transactions: DashboardRecentTransactions,
    pub spending_by_category: DashboardSpendingByCategory,
    pub insights: Vec<FinancialInsight>,
}

pub fn default_widget_layout() -> Vec<WidgetLayoutItem> {
    vec![
        WidgetLayoutItem {
            key: "total_balance".into(),
            title: "Account Balances".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "net_worth".into(),
            title: "Net Worth".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "safe_to_spend".into(),
            title: "Safe-to-Spend".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "daily_allowance".into(),
            title: "Daily Allowance".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "cash_flow".into(),
            title: "Cash Flow".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "budget_overview".into(),
            title: "Budget Health".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "savings_progress".into(),
            title: "Savings Goals".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "recent_transactions".into(),
            title: "Recent Transactions".into(),
            enabled: true,
        },
        WidgetLayoutItem {
            key: "spending_by_category".into(),
            title: "Category Spending".into(),
            enabled: true,
        },
    ]
}

pub fn get_dashboard_layout(conn: &Connection) -> AppResult<Vec<WidgetLayoutItem>> {
    let raw: Option<String> = conn
        .query_row("SELECT widgets FROM dashboard_layout LIMIT 1;", [], |r| {
            r.get(0)
        })
        .optional()?;
    match raw {
        Some(json_str) => serde_json::from_str(&json_str)
            .map_err(|e| AppError::Database(format!("Corrupt dashboard_layout JSON: {e}"))),
        None => Ok(default_widget_layout()),
    }
}

pub fn save_dashboard_layout(
    conn: &mut Connection,
    widgets: Vec<WidgetLayoutItem>,
) -> AppResult<Vec<WidgetLayoutItem>> {
    if widgets.is_empty() {
        return Err(AppError::validation("Dashboard layout cannot be empty"));
    }
    let json = serde_json::to_string(&widgets)
        .map_err(|e| AppError::Internal(format!("Serialize layout: {e}")))?;
    let now = Utc::now().to_rfc3339();
    let existing_id: Option<String> = conn
        .query_row("SELECT id FROM dashboard_layout LIMIT 1;", [], |r| r.get(0))
        .optional()?;
    if let Some(id) = existing_id {
        conn.execute(
            "UPDATE dashboard_layout SET widgets = ?1, version = version + 1, updated_at = ?2 WHERE id = ?3;",
            params![json, now, id],
        )?;
    } else {
        conn.execute(
            "INSERT INTO dashboard_layout (id, widgets, version, updated_at) VALUES (?1, ?2, 1, ?3);",
            params![uuid::Uuid::new_v4().to_string(), json, now],
        )?;
    }
    Ok(widgets)
}

pub fn reset_dashboard_layout(conn: &mut Connection) -> AppResult<Vec<WidgetLayoutItem>> {
    save_dashboard_layout(conn, default_widget_layout())
}

/// Single-round-trip IPC dashboard assembler. Fixes Defects #6, #14, and #16 (recent transactions
/// strictly exclude archived rows; savings match unified goals; FX never falls back silently to 1:1).
pub fn get_dashboard(
    conn: &mut Connection,
    params: &DashboardParams,
) -> AppResult<DashboardResponse> {
    let ws = get_workspace_context(conn)?;
    let today = today_in_timezone(&ws.timezone)?;
    let target_currency = params
        .currency
        .as_deref()
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| ws.reporting_currency.clone());
    let target_mu = get_currency_minor_unit(conn, &target_currency)?;

    let custom_start = params
        .start
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|s| {
            NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("start", "Expected YYYY-MM-DD"))
        })
        .transpose()?;
    let custom_end = params
        .end
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|s| {
            NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("end", "Expected YYYY-MM-DD"))
        })
        .transpose()?;

    let range = match params.period.as_deref().unwrap_or("calendar_month") {
        "last_30_days" | "30d" => DateRange {
            start: today - Duration::days(29),
            end: today,
        },
        "last_90_days" | "90d" => DateRange {
            start: today - Duration::days(89),
            end: today,
        },
        "ytd" => DateRange {
            start: NaiveDate::from_ymd_opt(today.year(), 1, 1)
                .ok_or_else(|| AppError::Internal("Invalid year start".to_string()))?,
            end: today,
        },
        "week" | "calendar_week" | "weekly" => resolve_period(
            PeriodKind::CalendarWeek,
            &ws.timezone,
            Some(today),
            custom_start,
            custom_end,
            ws.week_start,
        )?,
        "year" | "calendar_year" | "yearly" => resolve_period(
            PeriodKind::CalendarYear,
            &ws.timezone,
            Some(today),
            custom_start,
            custom_end,
            ws.week_start,
        )?,
        "all" | "all_time" => {
            let earliest: Option<String> = conn
                .query_row(
                    "SELECT MIN(occurred_on) FROM txn_transaction WHERE is_archived = 0;",
                    [],
                    |r| r.get(0),
                )
                .optional()?
                .flatten();
            let start = earliest
                .as_deref()
                .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
                .filter(|d| *d <= today)
                .unwrap_or_else(|| NaiveDate::from_ymd_opt(today.year(), 1, 1).unwrap_or(today));
            DateRange { start, end: today }
        }
        "custom" => resolve_period(
            PeriodKind::Custom,
            &ws.timezone,
            Some(today),
            custom_start,
            custom_end,
            ws.week_start,
        )?,
        _ => resolve_period(
            PeriodKind::CalendarMonth,
            &ws.timezone,
            Some(today),
            custom_start,
            custom_end,
            ws.week_start,
        )?,
    };
    let start_s = range.start.format("%Y-%m-%d").to_string();
    let end_s = range.end.format("%Y-%m-%d").to_string();

    let layout = get_dashboard_layout(conn)?;
    let widget_order: Vec<String> = layout
        .into_iter()
        .filter(|w| w.enabled)
        .map(|w| w.key)
        .collect();

    // 1. Account balances grouped by currency + storage bucket (Bank Phone/Card vs Cash Manual) + FX-converted total.
    let accounts = list_accounts(conn, false)?;
    let usd_mu = get_currency_minor_unit(conn, "USD").unwrap_or(2);
    let khr_mu = get_currency_minor_unit(conn, "KHR").unwrap_or(2);
    let mut by_curr: BTreeMap<String, i64> = BTreeMap::new();
    let mut bank_phone_usd: i64 = 0;
    let mut bank_phone_khr: i64 = 0;
    let mut bank_phone_cnt: usize = 0;
    let mut bank_card_usd: i64 = 0;
    let mut bank_card_khr: i64 = 0;
    let mut bank_card_cnt: usize = 0;
    let mut cash_usd: i64 = 0;
    let mut cash_khr: i64 = 0;
    let mut cash_cnt: usize = 0;
    let mut other_usd: i64 = 0;
    let mut other_khr: i64 = 0;
    let mut other_cnt: usize = 0;

    for a in &accounts {
        let signed = if a.nature == "liability" {
            -(a.balance_minor.max(0))
        } else {
            a.balance_minor
        };
        *by_curr.entry(a.currency.clone()).or_insert(0) += signed;

        match a.storage_group.as_str() {
            "bank_phone" => {
                bank_phone_cnt += 1;
                if a.currency == "USD" {
                    bank_phone_usd = bank_phone_usd.saturating_add(signed);
                } else if a.currency == "KHR" {
                    bank_phone_khr = bank_phone_khr.saturating_add(signed);
                }
            }
            "bank_card" => {
                bank_card_cnt += 1;
                if a.currency == "USD" {
                    bank_card_usd = bank_card_usd.saturating_add(signed);
                } else if a.currency == "KHR" {
                    bank_card_khr = bank_card_khr.saturating_add(signed);
                }
            }
            "cash_manual" => {
                cash_cnt += 1;
                if a.currency == "USD" {
                    cash_usd = cash_usd.saturating_add(signed);
                } else if a.currency == "KHR" {
                    cash_khr = cash_khr.saturating_add(signed);
                }
            }
            _ => {
                other_cnt += 1;
                if a.currency == "USD" {
                    other_usd = other_usd.saturating_add(signed);
                } else if a.currency == "KHR" {
                    other_khr = other_khr.saturating_add(signed);
                }
            }
        }
    }

    let make_bucket = |u: i64, k: i64, cnt: usize| DashboardMoneyBucket {
        usd: format_money(u, usd_mu),
        usd_minor: u,
        khr: format_money(k, khr_mu),
        khr_minor: k,
        accounts_count: cnt,
    };

    let money_breakdown = DashboardMoneyBreakdown {
        bank_phone: make_bucket(bank_phone_usd, bank_phone_khr, bank_phone_cnt),
        bank_card: make_bucket(bank_card_usd, bank_card_khr, bank_card_cnt),
        bank_total: make_bucket(
            bank_phone_usd.saturating_add(bank_card_usd),
            bank_phone_khr.saturating_add(bank_card_khr),
            bank_phone_cnt + bank_card_cnt,
        ),
        cash_manual: make_bucket(cash_usd, cash_khr, cash_cnt),
        other: make_bucket(other_usd, other_khr, other_cnt),
    };

    let mut balances = Vec::new();
    let mut converted_total_minor: i64 = 0;
    let mut rates_map = BTreeMap::new();
    let mut conv_unavail = false;

    for (curr, tot_minor) in by_curr {
        let mu = get_currency_minor_unit(conn, &curr)?;
        balances.push(DashboardBalanceItem {
            currency: curr.clone(),
            total: format_money(tot_minor, mu),
            total_minor: tot_minor,
        });
        if let Some(conv) = convert_amount_with_rates(
            conn,
            tot_minor,
            &curr,
            &target_currency,
            range.end.min(today),
            &mut rates_map,
        )? {
            converted_total_minor = converted_total_minor.saturating_add(conv);
        } else if tot_minor != 0 {
            conv_unavail = true;
        }
    }

    let converted_total = DashboardConvertedTotal {
        amount: format_money(converted_total_minor, target_mu),
        currency: target_currency.clone(),
        rate_policy: "period_end".to_string(),
        conversion_unavailable: conv_unavail,
        rates_used: rates_map
            .iter()
            .map(|((b, q), (rate, date))| DashboardRateUsed {
                pair: format!("{b}/{q}"),
                rate: rate.clone(),
                date: date.clone(),
            })
            .collect(),
    };

    // 2. Net Worth
    let nw = get_net_worth(conn, Some(&target_currency), params.as_of.as_deref())?;
    let net_worth = DashboardNetWorthSummary {
        amount: nw.net_worth,
        currency: nw.currency,
        assets: nw.assets,
        liabilities: nw.liabilities,
        conversion_unavailable: nw.conversion_unavailable,
        change: nw.change,
        breakdown: DashboardNetWorthBreakdown {
            assets: nw.breakdown.assets,
            liabilities: nw.breakdown.liabilities,
        },
    };

    // 3. Safe-to-Spend
    let sts = get_safe_to_spend(conn, Some(&target_currency), None)?;
    let safe_to_spend = DashboardSafeToSpend {
        display: sts.display,
        raw: sts.raw,
        is_negative: sts.is_negative,
        currency: sts.currency,
        components: DashboardSafeToSpendComponents {
            spendable_cash: sts.components.spendable_balance,
            pending_outflows: sts.components.pending_outflows,
            reserved_obligations: sts.components.reserved_bills,
            planned_savings: sts.components.planned_savings,
        },
        notes: sts.notes,
    };

    // 4. Daily Allowance
    let da = get_daily_allowance(conn, Some(&target_currency), params.period.as_deref())?;
    let daily_allowance = DashboardDailyAllowance {
        allowance: da.allowance,
        remaining_days: da.remaining_days,
        flexible_remaining: da.flexible_remaining,
        currency: da.currency,
        state: da.state,
        explanation: da.explanation,
    };

    // 5. Cash Flow
    let rep_params = ReportParams {
        start: Some(start_s.clone()),
        end: Some(end_s.clone()),
        currency: Some(target_currency.clone()),
        kind: Some("expense".to_string()),
        granularity: None,
    };
    let cf = get_cash_flow_report_with_options(conn, &rep_params, false)?;
    let inflows = cf
        .totals
        .get("inflows")
        .cloned()
        .unwrap_or_else(|| format_money(0, target_mu));
    let outflows = cf
        .totals
        .get("outflows")
        .cloned()
        .unwrap_or_else(|| format_money(0, target_mu));
    let net_cf = cf
        .totals
        .get("net_cash_flow")
        .cloned()
        .unwrap_or_else(|| format_money(0, target_mu));
    let cash_flow = DashboardCashFlow {
        inflows: inflows.clone(),
        outflows: outflows.clone(),
        net_cash_flow: net_cf.clone(),
        table: vec![
            DashboardCashFlowRow {
                item: "Inflows".to_string(),
                amount: inflows,
            },
            DashboardCashFlowRow {
                item: "Outflows".to_string(),
                amount: outflows,
            },
            DashboardCashFlowRow {
                item: "Net Cash Flow".to_string(),
                amount: net_cf,
            },
        ],
    };

    // 6. Budget Health
    let budgets = list_budgets(conn, false)?;
    let budget_items: Vec<DashboardBudgetOverviewItem> = budgets
        .into_iter()
        .filter_map(|b| {
            let cp = b.current_period?;
            Some(DashboardBudgetOverviewItem {
                id: b.id,
                name: b.name,
                category_name: Some(b.category.name),
                spent: cp.spent,
                base: cp.total_available,
                remaining: cp.remaining,
                percent_used: cp.spent_percentage,
                is_over_budget: cp.health_status == "over_budget",
                currency: b.currency,
            })
        })
        .collect();
    let budget_overview = DashboardBudgetOverview {
        state: if budget_items.is_empty() {
            "empty".to_string()
        } else {
            "ready".to_string()
        },
        reason: if budget_items.is_empty() {
            Some("No active budgets configured".to_string())
        } else {
            None
        },
        items: budget_items,
    };

    // 7. Savings Goals Progress (unified via domain::savings)
    let goals = list_savings_goals(conn, false)?;
    let savings_items: Vec<DashboardSavingsGoalItem> = goals
        .into_iter()
        .map(|g| DashboardSavingsGoalItem {
            id: g.id,
            name: g.name,
            target: g.target_amount,
            contributed: g.current_amount,
            progress_percent: g.progress_percent,
            target_date: g.target_date,
            currency: g.currency,
        })
        .collect();
    let savings_progress = DashboardSavingsProgress {
        state: if savings_items.is_empty() {
            "empty".to_string()
        } else {
            "ready".to_string()
        },
        reason: if savings_items.is_empty() {
            Some("No active savings goals yet".to_string())
        } else {
            None
        },
        items: savings_items,
    };

    // 8. Recent Transactions (Fixes Defect #16: strictly `t.is_archived = 0`)
    let mut rt_stmt = conn.prepare(
        "SELECT t.id, t.title, t.amount_minor, t.transaction_type, t.currency_code,
                a.name, c.name, t.occurred_on, t.status
         FROM txn_transaction t
         JOIN account a ON a.id = t.account_id
         LEFT JOIN category c ON c.id = t.category_id
         WHERE t.is_archived = 0
         ORDER BY t.occurred_on DESC, t.created_at DESC
         LIMIT 8;",
    )?;
    let rt_rows = rt_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, Option<String>>(5)?,
                r.get::<_, Option<String>>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, String>(8)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    drop(rt_stmt);

    let mut recent_items = Vec::with_capacity(rt_rows.len());
    for (id, title, amt_minor, ttype, curr, acct_name, cat_name, occurred_on, status) in rt_rows {
        let mu = get_currency_minor_unit(conn, &curr)?;
        recent_items.push(DashboardRecentTxItem {
            id,
            title,
            amount: format_money(amt_minor, mu),
            amount_minor: amt_minor,
            transaction_type: ttype,
            currency: curr,
            account_name: acct_name,
            category_name: cat_name,
            occurred_on,
            status,
        });
    }
    let recent_transactions = DashboardRecentTransactions {
        state: if recent_items.is_empty() {
            "empty".to_string()
        } else {
            "ready".to_string()
        },
        reason: if recent_items.is_empty() {
            Some("No transactions recorded yet".to_string())
        } else {
            None
        },
        items: recent_items,
    };

    // 9. Spending by Category
    let cat_rep = get_category_report_with_options(conn, &rep_params, false)?;
    let mut cat_items = Vec::new();
    for row in &cat_rep.table {
        if let Some(obj) = row.as_object() {
            let name = obj
                .get("category_name")
                .and_then(|v| v.as_str())
                .unwrap_or("Other")
                .to_string();
            let amt = obj
                .get("amount")
                .and_then(|v| v.as_str())
                .unwrap_or("0.00")
                .to_string();
            let pct = obj
                .get("percentage")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            cat_items.push(DashboardCategorySpendItem {
                category_name: name,
                amount: amt,
                percentage: pct,
            });
        }
    }
    let spending_by_category = DashboardSpendingByCategory {
        state: if cat_items.is_empty() {
            "empty".to_string()
        } else {
            "ready".to_string()
        },
        reason: if cat_items.is_empty() {
            Some("No expenses in selected period".to_string())
        } else {
            None
        },
        categories: cat_items,
        total_spending: cat_rep.totals.get("total").cloned(),
    };

    // 10. Top 3 offline insights
    let insights: Vec<FinancialInsight> = get_insights(conn)?.into_iter().take(3).collect();

    Ok(DashboardResponse {
        period: DashboardPeriod {
            start: start_s,
            end: end_s,
            timezone: ws.timezone,
        },
        widget_order,
        currency: target_currency,
        balances,
        money_breakdown,
        converted_total,
        net_worth,
        safe_to_spend,
        daily_allowance,
        cash_flow,
        budget_overview,
        savings_progress,
        recent_transactions,
        spending_by_category,
        insights,
    })
}
