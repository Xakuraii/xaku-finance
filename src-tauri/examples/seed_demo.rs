use std::path::PathBuf;

use chrono::{Datelike, Duration, NaiveDate, Utc};
use rusqlite::Connection;
use xakufinance_lib::backup::service::create_backup;
use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, CreateAccountInput};
use xakufinance_lib::domain::analytics::{
    create_recurring_obligation, get_net_worth, get_net_worth_history,
    update_emergency_fund_config, CreateRecurringObligationInput, UpdateEmergencyFundConfigInput,
};
use xakufinance_lib::domain::budgets::{
    close_budget_period, create_budget, create_financial_period, CreateBudgetInput,
    CreateFinancialPeriodInput,
};
use xakufinance_lib::domain::categories::{create_category, list_categories, CreateCategoryInput};
use xakufinance_lib::domain::currency::{upsert_exchange_rate, UpsertExchangeRateInput};
use xakufinance_lib::domain::dashboard::{get_dashboard, DashboardParams};
use xakufinance_lib::domain::debts::{
    create_liability, record_accrued_interest, record_debt_repayment, CreateLiabilityInput,
    RecordAccruedInterestInput, RecordRepaymentInput,
};
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::notifications::evaluate_notifications;
use xakufinance_lib::domain::periods::month_end;
use xakufinance_lib::domain::reports::{get_cash_flow_report, ReportParams};
use xakufinance_lib::domain::savings::{
    create_savings_goal, record_savings_contribution, CreateSavingsGoalInput,
    RecordContributionInput,
};
use xakufinance_lib::domain::settings::reset_local_data;
use xakufinance_lib::domain::transactions::{
    create_transaction, update_transaction, CreateTransactionInput, SplitInput,
    UpdateTransactionInput,
};
use xakufinance_lib::domain::transfers::{create_transfer, CreateTransferInput};
use xakufinance_lib::errors::{AppError, AppResult};
use xakufinance_lib::security::keystore::KeyStore;

const MONTHS_BACK: i32 = 12;

fn resolve_data_dir() -> AppResult<(PathBuf, bool)> {
    let mut custom_dir: Option<PathBuf> = None;
    let mut allow_prod = false;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--data-dir" {
            if let Some(val) = args.next() {
                custom_dir = Some(PathBuf::from(val));
            } else {
                return Err(AppError::validation("--data-dir requires a path argument"));
            }
        } else if arg == "--allow-prod" {
            allow_prod = true;
        }
    }
    if let Some(dir) = custom_dir {
        return Ok((dir, allow_prod));
    }
    let local_app_data = std::env::var_os("LOCALAPPDATA")
        .ok_or_else(|| AppError::Internal("LOCALAPPDATA environment variable is not set".into()))?;
    Ok((
        PathBuf::from(local_app_data).join("com.xakuprojects.xakufinance.dev"),
        allow_prod,
    ))
}

fn shift_month_back(today: NaiveDate, months_back: i32) -> (i32, u32) {
    let total_months = today.year() * 12 + (today.month() as i32 - 1) - months_back;
    let year = total_months.div_euclid(12);
    let month = (total_months.rem_euclid(12) + 1) as u32;
    (year, month)
}

fn date_in_month(today: NaiveDate, months_back: i32, preferred_day: u32) -> NaiveDate {
    let (year, month) = shift_month_back(today, months_back);
    let last = month_end(year, month).expect("valid month end").day();
    let max_allowed = if months_back == 0 {
        today.day().min(last)
    } else {
        last
    };
    let day = preferred_day.min(max_allowed).max(1);
    NaiveDate::from_ymd_opt(year, month, day).expect("valid shifted date")
}

fn recent_day(today: NaiveDate, days_ago: i64, floor: NaiveDate) -> NaiveDate {
    (today - Duration::days(days_ago)).max(floor)
}

fn ensure_category(
    conn: &mut Connection,
    name: &str,
    kind: &str,
    icon: &str,
    color: &str,
) -> AppResult<String> {
    let existing = list_categories(conn, false, Some(kind))?;
    if let Some(found) = existing.iter().find(|c| c.name.eq_ignore_ascii_case(name)) {
        return Ok(found.id.clone());
    }
    let created = create_category(
        conn,
        CreateCategoryInput {
            name: name.to_string(),
            kind: kind.to_string(),
            parent_id: None,
            icon: Some(icon.to_string()),
            color: Some(color.to_string()),
            sort_order: None,
        },
    )?;
    Ok(created.id)
}

struct DemoTx<'a> {
    tx_type: &'a str,
    account_id: &'a str,
    currency: &'a str,
    amount: &'a str,
    occurred_on: NaiveDate,
    title: &'a str,
    category_id: &'a str,
    necessity: &'a str,
    tags: &'a [&'a str],
    status: &'a str,
    merchant: Option<&'a str>,
}

fn post_tx(conn: &mut Connection, spec: DemoTx<'_>) -> AppResult<()> {
    create_transaction(
        conn,
        CreateTransactionInput {
            transaction_type: spec.tx_type.to_string(),
            account_id: spec.account_id.to_string(),
            amount: spec.amount.to_string(),
            currency: Some(spec.currency.to_string()),
            occurred_on: spec.occurred_on.format("%Y-%m-%d").to_string(),
            title: spec.title.to_string(),
            category_id: Some(spec.category_id.to_string()),
            splits: None,
            tags: Some(spec.tags.iter().map(|s| s.to_string()).collect()),
            necessity: Some(spec.necessity.to_string()),
            status: Some(spec.status.to_string()),
            description: None,
            notes: Some("Demo showcase entry".to_string()),
            merchant: spec.merchant.map(|m| m.to_string()),
        },
    )?;
    Ok(())
}

fn main() -> AppResult<()> {
    let (root, allow_prod) = resolve_data_dir()?;
    let is_prod_dir = root
        .file_name()
        .map(|n| {
            n.to_string_lossy()
                .eq_ignore_ascii_case("com.xakuprojects.xakufinance")
        })
        .unwrap_or(false);
    if is_prod_dir && !allow_prod {
        return Err(AppError::validation(
            "Refusing to seed production database (com.xakuprojects.xakufinance). Demo data belongs in com.xakuprojects.xakufinance.dev only.",
        ));
    }

    // Remove previous dev demo DB cleanly so every run starts fresh
    if root.exists() && !is_prod_dir {
        let _ = std::fs::remove_dir_all(&root);
    }

    let paths = AppPaths::from_root(root.clone())?;
    let keystore = KeyStore::os_default();
    let db = DatabaseManager::open(paths, &keystore)?;

    if is_prod_dir && db.get_bootstrap_workspace()?.is_some() {
        let backup = create_backup(&db, None, None, "pre_restore")?;
        println!("[Backup] Saved existing data to: {}", backup.file_path);
    }

    db.with_writer(|conn| {
        reset_local_data(conn, "RESET")?;
        Ok(())
    })?;

    db.initialize_workspace(
        "Xaku Demo Workspace".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "Asia/Phnom_Penh".to_string(),
        "dark".to_string(),
        1,
    )?;

    let today = Utc::now().date_naive();
    let first_date = date_in_month(today, MONTHS_BACK, 1);
    let opened_on = first_date.format("%Y-%m-%d").to_string();

    // 13 months of realistic USD -> KHR reference rates
    let fx_rates: [(i32, &str); 13] = [
        (12, "4040"),
        (11, "4045"),
        (10, "4050"),
        (9, "4055"),
        (8, "4065"),
        (7, "4070"),
        (6, "4060"),
        (5, "4075"),
        (4, "4085"),
        (3, "4095"),
        (2, "4100"),
        (1, "4110"),
        (0, "4100"),
    ];

    db.with_writer(|conn| {
        for (back, rate) in fx_rates {
            upsert_exchange_rate(
                conn,
                UpsertExchangeRateInput {
                    base_currency: "USD".into(),
                    quote_currency: "KHR".into(),
                    rate: rate.into(),
                    effective_date: date_in_month(today, back, 1).format("%Y-%m-%d").to_string(),
                    source: Some("manual".into()),
                },
            )?;
        }

        // ------------------------------------------------------------------
        // Accounts organized across the 3 Money storage groups (USD + KHR)
        // ------------------------------------------------------------------
        let aba_usd = create_account(
            conn,
            CreateAccountInput {
                name: "ABA Mobile USD".into(),
                account_type: "checking".into(),
                storage_group: Some("bank_phone".into()),
                custom_group_label: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Primary phone bank app (USD)".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(1),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("2450.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let aba_khr = create_account(
            conn,
            CreateAccountInput {
                name: "ABA Mobile KHR".into(),
                account_type: "checking".into(),
                storage_group: Some("bank_phone".into()),
                custom_group_label: None,
                currency: "KHR".into(),
                nature: Some("asset".into()),
                description: Some("Primary phone bank app (KHR / KHQR)".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(2),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("2200000.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let wing_khr = create_account(
            conn,
            CreateAccountInput {
                name: "Wing Bank KHR".into(),
                account_type: "ewallet".into(),
                storage_group: Some("bank_phone".into()),
                custom_group_label: None,
                currency: "KHR".into(),
                nature: Some("asset".into()),
                description: Some("Second phone bank provider (KHR)".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(3),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("620000.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let card_usd = create_account(
            conn,
            CreateAccountInput {
                name: "ACLEDA Visa Card USD".into(),
                account_type: "checking".into(),
                storage_group: Some("bank_card".into()),
                custom_group_label: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Physical debit card outside phone (USD)".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(3),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("950.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let card_khr = create_account(
            conn,
            CreateAccountInput {
                name: "ACLEDA Card KHR".into(),
                account_type: "checking".into(),
                storage_group: Some("bank_card".into()),
                custom_group_label: None,
                currency: "KHR".into(),
                nature: Some("asset".into()),
                description: Some("Physical debit card outside phone (KHR)".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(4),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("1450000.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let cash_usd = create_account(
            conn,
            CreateAccountInput {
                name: "Cash Wallet USD".into(),
                account_type: "cash".into(),
                storage_group: Some("cash_manual".into()),
                custom_group_label: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Manual physical USD notes in wallet".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(5),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("340.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let cash_khr = create_account(
            conn,
            CreateAccountInput {
                name: "Cash Wallet KHR".into(),
                account_type: "cash".into(),
                storage_group: Some("cash_manual".into()),
                custom_group_label: None,
                currency: "KHR".into(),
                nature: Some("asset".into()),
                description: Some("Manual physical Riel notes in wallet".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(6),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("680000.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let emergency_vault = create_account(
            conn,
            CreateAccountInput {
                name: "Emergency Reserve".into(),
                account_type: "savings".into(),
                storage_group: Some("other".into()),
                custom_group_label: Some("Safety Vault".into()),
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Dedicated 6-month safety net".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: Some(7),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("4200.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let portfolio = create_account(
            conn,
            CreateAccountInput {
                name: "Index Portfolio".into(),
                account_type: "investment".into(),
                storage_group: Some("other".into()),
                custom_group_label: Some("Safety Vault".into()),
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Long-term ETF holdings".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: Some(8),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("3500.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let visa_credit = create_account(
            conn,
            CreateAccountInput {
                name: "Visa Signature".into(),
                account_type: "credit_card".into(),
                storage_group: Some("bank_card".into()),
                custom_group_label: None,
                currency: "USD".into(),
                nature: Some("liability".into()),
                description: Some("Rewards credit card for online & travel".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(true),
                display_order: Some(9),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("360.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        // Categories
        let cat_salary = ensure_category(conn, "Salary", "income", "briefcase", "#10b981")?;
        let cat_freelance = ensure_category(conn, "Freelance", "income", "laptop", "#14b8a6")?;
        let cat_dividends = ensure_category(conn, "Dividends", "income", "trending-up", "#f0b90b")?;
        let cat_housing = ensure_category(conn, "Housing", "expense", "home", "#f0b90b")?;
        let cat_groceries =
            ensure_category(conn, "Groceries", "expense", "shopping-cart", "#34d399")?;
        let cat_dining = ensure_category(conn, "Dining", "expense", "utensils", "#fb7185")?;
        let cat_transport = ensure_category(conn, "Transport", "expense", "car", "#60a5fa")?;
        let cat_utilities = ensure_category(conn, "Utilities", "expense", "zap", "#a78bfa")?;
        let cat_health = ensure_category(conn, "Healthcare", "expense", "heart-pulse", "#2dd4bf")?;
        let cat_shopping = ensure_category(conn, "Shopping", "expense", "shopping-bag", "#f59e0b")?;
        let cat_subs = ensure_category(conn, "Subscriptions", "expense", "repeat", "#38bdf8")?;

        // ------------------------------------------------------------------
        // 13 months of realistic multi-currency & multi-payment-method flows
        // Ensures Week, Month, 30D, 90D, YTD, Year, All, and Compare tabs shine
        // ------------------------------------------------------------------
        struct MonthPlan {
            back: i32,
            salary: &'static str,
            freelance: &'static str,
            dividends: &'static str,
            khr_side: &'static str,
            groceries_usd: &'static str,
            khr_market: &'static str,
            dining_usd: &'static str,
            cash_coffee_khr: &'static str,
            transport_usd: &'static str,
            utilities_usd: &'static str,
            health_usd: &'static str,
            shopping_usd: &'static str,
            subs_usd: &'static str,
        }

        let months = [
            MonthPlan {
                back: 12,
                salary: "3300.00",
                freelance: "380.00",
                dividends: "95.00",
                khr_side: "560000.00",
                groceries_usd: "240.00",
                khr_market: "200000.00",
                dining_usd: "155.00",
                cash_coffee_khr: "75000.00",
                transport_usd: "85.00",
                utilities_usd: "120.00",
                health_usd: "40.00",
                shopping_usd: "130.00",
                subs_usd: "38.00",
            },
            MonthPlan {
                back: 11,
                salary: "3300.00",
                freelance: "520.00",
                dividends: "98.00",
                khr_side: "610000.00",
                groceries_usd: "255.00",
                khr_market: "215000.00",
                dining_usd: "172.00",
                cash_coffee_khr: "82000.00",
                transport_usd: "92.00",
                utilities_usd: "124.00",
                health_usd: "65.00",
                shopping_usd: "175.00",
                subs_usd: "38.00",
            },
            MonthPlan {
                back: 10,
                salary: "3450.00",
                freelance: "290.00",
                dividends: "102.00",
                khr_side: "520000.00",
                groceries_usd: "260.00",
                khr_market: "230000.00",
                dining_usd: "148.00",
                cash_coffee_khr: "70000.00",
                transport_usd: "98.00",
                utilities_usd: "118.00",
                health_usd: "35.00",
                shopping_usd: "120.00",
                subs_usd: "40.00",
            },
            MonthPlan {
                back: 9,
                salary: "3450.00",
                freelance: "680.00",
                dividends: "105.00",
                khr_side: "640000.00",
                groceries_usd: "250.00",
                khr_market: "225000.00",
                dining_usd: "184.00",
                cash_coffee_khr: "85000.00",
                transport_usd: "88.00",
                utilities_usd: "130.00",
                health_usd: "125.00",
                shopping_usd: "210.00",
                subs_usd: "40.00",
            },
            MonthPlan {
                back: 8,
                salary: "3600.00",
                freelance: "410.00",
                dividends: "108.00",
                khr_side: "590000.00",
                groceries_usd: "270.00",
                khr_market: "240000.00",
                dining_usd: "162.00",
                cash_coffee_khr: "78000.00",
                transport_usd: "104.00",
                utilities_usd: "132.00",
                health_usd: "50.00",
                shopping_usd: "140.00",
                subs_usd: "42.00",
            },
            MonthPlan {
                back: 7,
                salary: "3600.00",
                freelance: "740.00",
                dividends: "110.00",
                khr_side: "710000.00",
                groceries_usd: "268.00",
                khr_market: "235000.00",
                dining_usd: "198.00",
                cash_coffee_khr: "88000.00",
                transport_usd: "96.00",
                utilities_usd: "126.00",
                health_usd: "55.00",
                shopping_usd: "220.00",
                subs_usd: "42.00",
            },
            MonthPlan {
                back: 6,
                salary: "3750.00",
                freelance: "420.00",
                dividends: "112.00",
                khr_side: "680000.00",
                groceries_usd: "265.00",
                khr_market: "240000.00",
                dining_usd: "165.00",
                cash_coffee_khr: "90000.00",
                transport_usd: "92.00",
                utilities_usd: "128.00",
                health_usd: "45.00",
                shopping_usd: "145.00",
                subs_usd: "42.00",
            },
            MonthPlan {
                back: 5,
                salary: "3750.00",
                freelance: "840.00",
                dividends: "124.00",
                khr_side: "790000.00",
                groceries_usd: "290.00",
                khr_market: "210000.00",
                dining_usd: "215.00",
                cash_coffee_khr: "95000.00",
                transport_usd: "118.00",
                utilities_usd: "136.00",
                health_usd: "245.00",
                shopping_usd: "190.00",
                subs_usd: "42.00",
            },
            MonthPlan {
                back: 4,
                salary: "3900.00",
                freelance: "310.00",
                dividends: "135.00",
                khr_side: "620000.00",
                groceries_usd: "310.00",
                khr_market: "280000.00",
                dining_usd: "180.00",
                cash_coffee_khr: "84000.00",
                transport_usd: "144.00",
                utilities_usd: "154.00",
                health_usd: "60.00",
                shopping_usd: "320.00",
                subs_usd: "45.00",
            },
            MonthPlan {
                back: 3,
                salary: "3900.00",
                freelance: "1050.00",
                dividends: "142.00",
                khr_side: "940000.00",
                groceries_usd: "275.00",
                khr_market: "250000.00",
                dining_usd: "195.00",
                cash_coffee_khr: "92000.00",
                transport_usd: "105.00",
                utilities_usd: "132.00",
                health_usd: "75.00",
                shopping_usd: "160.00",
                subs_usd: "45.00",
            },
            MonthPlan {
                back: 2,
                salary: "4150.00",
                freelance: "560.00",
                dividends: "158.00",
                khr_side: "820000.00",
                groceries_usd: "305.00",
                khr_market: "295000.00",
                dining_usd: "248.00",
                cash_coffee_khr: "110000.00",
                transport_usd: "130.00",
                utilities_usd: "148.00",
                health_usd: "170.00",
                shopping_usd: "250.00",
                subs_usd: "48.00",
            },
            MonthPlan {
                back: 1,
                salary: "4150.00",
                freelance: "1240.00",
                dividends: "168.00",
                khr_side: "1100000.00",
                groceries_usd: "330.00",
                khr_market: "320000.00",
                dining_usd: "268.00",
                cash_coffee_khr: "105000.00",
                transport_usd: "112.00",
                utilities_usd: "142.00",
                health_usd: "55.00",
                shopping_usd: "360.00",
                subs_usd: "48.00",
            },
            MonthPlan {
                back: 0,
                salary: "4350.00",
                freelance: "780.00",
                dividends: "180.00",
                khr_side: "880000.00",
                groceries_usd: "290.00",
                khr_market: "260000.00",
                dining_usd: "245.00",
                cash_coffee_khr: "96000.00",
                transport_usd: "96.00",
                utilities_usd: "115.00",
                health_usd: "95.00",
                shopping_usd: "240.00",
                subs_usd: "48.00",
            },
        ];

        for m in &months {
            // Income via Phone App (ABA) & Index Portfolio
            post_tx(
                conn,
                DemoTx {
                    tx_type: "income",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: m.salary,
                    occurred_on: date_in_month(today, m.back, 1),
                    title: "Monthly Salary Deposit",
                    category_id: &cat_salary,
                    necessity: "essential",
                    tags: &["payroll", "work"],
                    status: "completed",
                    merchant: Some("Xaku Systems"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "income",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: m.freelance,
                    occurred_on: date_in_month(today, m.back, 10),
                    title: "Freelance Design Retainer",
                    category_id: &cat_freelance,
                    necessity: "important",
                    tags: &["work", "consulting"],
                    status: "completed",
                    merchant: Some("Client Studio"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "income",
                    account_id: &portfolio.id,
                    currency: "USD",
                    amount: m.dividends,
                    occurred_on: date_in_month(today, m.back, 14),
                    title: "ETF Monthly Distribution",
                    category_id: &cat_dividends,
                    necessity: "important",
                    tags: &["investing"],
                    status: "completed",
                    merchant: Some("Vanguard ETF"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "income",
                    account_id: &aba_khr.id,
                    currency: "KHR",
                    amount: m.khr_side,
                    occurred_on: date_in_month(today, m.back, 6),
                    title: "Local Workshop Fee (KHR)",
                    category_id: &cat_freelance,
                    necessity: "important",
                    tags: &["khr", "work"],
                    status: "completed",
                    merchant: Some("Phnom Penh Co-Lab"),
                },
            )?;

            // Expenses spread across Phone App, Physical Card, and Manual Cash
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: "750.00",
                    occurred_on: date_in_month(today, m.back, 2),
                    title: "Apartment Rent & Building Fee",
                    category_id: &cat_housing,
                    necessity: "essential",
                    tags: &["fixed", "housing"],
                    status: "completed",
                    merchant: Some("BKK Residence"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &card_usd.id,
                    currency: "USD",
                    amount: m.groceries_usd,
                    occurred_on: date_in_month(today, m.back, 5),
                    title: "Supermarket & Fresh Produce",
                    category_id: &cat_groceries,
                    necessity: "essential",
                    tags: &["food", "card"],
                    status: "completed",
                    merchant: Some("Aeon Supermarket"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &cash_khr.id,
                    currency: "KHR",
                    amount: m.khr_market,
                    occurred_on: date_in_month(today, m.back, 7),
                    title: "Morning Market Groceries",
                    category_id: &cat_groceries,
                    necessity: "essential",
                    tags: &["food", "khr", "cash"],
                    status: "completed",
                    merchant: Some("Russian Market"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &visa_credit.id,
                    currency: "USD",
                    amount: m.dining_usd,
                    occurred_on: date_in_month(today, m.back, 9),
                    title: "Dinner Out & Weekend Bistro",
                    category_id: &cat_dining,
                    necessity: "lifestyle",
                    tags: &["food", "social"],
                    status: "completed",
                    merchant: Some("Bistro Langka"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &aba_khr.id,
                    currency: "KHR",
                    amount: m.cash_coffee_khr,
                    occurred_on: date_in_month(today, m.back, 11),
                    title: "KHQR Coffee & Bakery",
                    category_id: &cat_dining,
                    necessity: "lifestyle",
                    tags: &["coffee", "khqr"],
                    status: "completed",
                    merchant: Some("Brown Coffee"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &cash_usd.id,
                    currency: "USD",
                    amount: m.transport_usd,
                    occurred_on: date_in_month(today, m.back, 12),
                    title: "Fuel & PassApp Rides",
                    category_id: &cat_transport,
                    necessity: "essential",
                    tags: &["commute", "cash"],
                    status: "completed",
                    merchant: Some("Total / PassApp"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: m.utilities_usd,
                    occurred_on: date_in_month(today, m.back, 8),
                    title: "Electricity, Water & Fiber",
                    category_id: &cat_utilities,
                    necessity: "essential",
                    tags: &["fixed", "bills"],
                    status: "completed",
                    merchant: Some("EDC & MekongNet"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &card_khr.id,
                    currency: "KHR",
                    amount: "85000.00",
                    occurred_on: date_in_month(today, m.back, 13),
                    title: "Pharmacy & Essentials (Card KHR)",
                    category_id: &cat_health,
                    necessity: "important",
                    tags: &["health", "khr", "card"],
                    status: "completed",
                    merchant: Some("Ucare Pharmacy"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: m.health_usd,
                    occurred_on: date_in_month(today, m.back, 15),
                    title: "Clinic & Dental Visit",
                    category_id: &cat_health,
                    necessity: "important",
                    tags: &["health"],
                    status: "completed",
                    merchant: Some("Royal Phnom Penh Clinic"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &visa_credit.id,
                    currency: "USD",
                    amount: m.shopping_usd,
                    occurred_on: date_in_month(today, m.back, 16),
                    title: "Home Gear & Apparel",
                    category_id: &cat_shopping,
                    necessity: "lifestyle",
                    tags: &["retail"],
                    status: "completed",
                    merchant: Some("Exchange Square"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &aba_usd.id,
                    currency: "USD",
                    amount: m.subs_usd,
                    occurred_on: date_in_month(today, m.back, 4),
                    title: "Cloud Storage, Music & Dev Tools",
                    category_id: &cat_subs,
                    necessity: "lifestyle",
                    tags: &["fixed", "software"],
                    status: "completed",
                    merchant: Some("Apple / JetBrains"),
                },
            )?;

            // Monthly transfers keeping all 3 storage buckets topped up cleanly
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: aba_usd.id.clone(),
                    destination_account_id: visa_credit.id.clone(),
                    source_amount: "320.00".into(),
                    destination_amount: Some("320.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 17)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("Monthly Visa bill settlement".into()),
                },
            )?;
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: aba_usd.id.clone(),
                    destination_account_id: card_usd.id.clone(),
                    source_amount: "300.00".into(),
                    destination_amount: Some("300.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 3)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("Top-up ACLEDA physical debit card".into()),
                },
            )?;
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: aba_usd.id.clone(),
                    destination_account_id: cash_usd.id.clone(),
                    source_amount: "120.00".into(),
                    destination_amount: Some("120.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 4)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("ATM cash withdrawal to wallet".into()),
                },
            )?;
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: aba_khr.id.clone(),
                    destination_account_id: cash_khr.id.clone(),
                    source_amount: "300000.00".into(),
                    destination_amount: Some("300000.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 6)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("ATM Riel withdrawal to wallet".into()),
                },
            )?;
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: aba_khr.id.clone(),
                    destination_account_id: card_khr.id.clone(),
                    source_amount: "120000.00".into(),
                    destination_amount: Some("120000.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 7)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("Top-up ACLEDA physical card (KHR)".into()),
                },
            )?;
        }

        // Extra recent entries in the last 7 days so Dashboard "Week" filter is lively
        post_tx(
            conn,
            DemoTx {
                tx_type: "expense",
                account_id: &cash_khr.id,
                currency: "KHR",
                amount: "32000.00",
                occurred_on: recent_day(today, 2, first_date),
                title: "Morning Noodle & Iced Coffee",
                category_id: &cat_dining,
                necessity: "lifestyle",
                tags: &["food", "cash", "khr"],
                status: "completed",
                merchant: Some("Local Cafe"),
            },
        )?;
        post_tx(
            conn,
            DemoTx {
                tx_type: "expense",
                account_id: &aba_khr.id,
                currency: "KHR",
                amount: "45000.00",
                occurred_on: recent_day(today, 1, first_date),
                title: "Tuk-tuk & Errands (KHQR)",
                category_id: &cat_transport,
                necessity: "essential",
                tags: &["commute", "khqr"],
                status: "completed",
                merchant: Some("Grab / PassApp"),
            },
        )?;

        // Split transaction showcasing multi-category breakdown
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: card_usd.id.clone(),
                amount: "84.50".into(),
                currency: Some("USD".into()),
                occurred_on: recent_day(today, 3, first_date)
                    .format("%Y-%m-%d")
                    .to_string(),
                title: "Aeon Mall Combined Run".into(),
                category_id: None,
                splits: Some(vec![
                    SplitInput {
                        category_id: cat_groceries.clone(),
                        amount: "54.50".into(),
                        memo: Some("Fresh groceries".into()),
                    },
                    SplitInput {
                        category_id: cat_shopping.clone(),
                        amount: "30.00".into(),
                        memo: Some("Household supplies".into()),
                    },
                ]),
                tags: Some(vec!["split".into(), "card".into()]),
                necessity: Some("essential".into()),
                status: Some("completed".into()),
                description: None,
                notes: Some("Demo split transaction".into()),
                merchant: Some("Aeon Mall".into()),
            },
        )?;

        // Pending bill + cross-currency FX transfer + investment contribution
        post_tx(
            conn,
            DemoTx {
                tx_type: "expense",
                account_id: &aba_usd.id,
                currency: "USD",
                amount: "135.00",
                occurred_on: today,
                title: "Pending Electric & Water Statement",
                category_id: &cat_utilities,
                necessity: "essential",
                tags: &["fixed", "pending"],
                status: "pending",
                merchant: Some("EDC"),
            },
        )?;

        create_transfer(
            conn,
            CreateTransferInput {
                source_account_id: aba_usd.id.clone(),
                destination_account_id: aba_khr.id.clone(),
                source_amount: "250.00".into(),
                destination_amount: Some("1025000.00".into()),
                rate: Some("4100".into()),
                reference_rate: Some("4100".into()),
                transfer_fee: Some("1.00".into()),
                transfer_fee_category_id: Some(cat_utilities.clone()),
                conversion_fee_category_id: None,
                occurred_on: date_in_month(today, 1, 18).format("%Y-%m-%d").to_string(),
                notes: Some("FX conversion USD -> KHR inside ABA app".into()),
            },
        )?;

        create_transfer(
            conn,
            CreateTransferInput {
                source_account_id: aba_usd.id.clone(),
                destination_account_id: portfolio.id.clone(),
                source_amount: "450.00".into(),
                destination_amount: Some("450.00".into()),
                rate: Some("1.0".into()),
                reference_rate: None,
                transfer_fee: None,
                transfer_fee_category_id: None,
                conversion_fee_category_id: None,
                occurred_on: date_in_month(today, 0, 5).format("%Y-%m-%d").to_string(),
                notes: Some("Monthly ETF portfolio contribution".into()),
            },
        )?;

        // Edited transaction (v2 revision) to showcase Revision History dropdown
        let edited_tx = create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: aba_usd.id.clone(),
                amount: "28.50".into(),
                currency: Some("USD".into()),
                occurred_on: recent_day(today, 2, first_date)
                    .format("%Y-%m-%d")
                    .to_string(),
                title: "Food Delivery Dinner".into(),
                category_id: Some(cat_dining.clone()),
                splits: None,
                tags: Some(vec!["delivery".into(), "food".into()]),
                necessity: Some("lifestyle".into()),
                status: Some("completed".into()),
                description: None,
                notes: Some("Initial receipt entry".into()),
                merchant: Some("Nham24".into()),
            },
        )?;
        update_transaction(
            conn,
            &edited_tx.id,
            UpdateTransactionInput {
                expected_version: edited_tx.version,
                reason: "Added delivery tip from paper receipt".into(),
                amount: Some("31.00".into()),
                occurred_on: None,
                title: None,
                description: None,
                notes: Some("Includes $2.50 rider tip".into()),
                merchant: None,
                category_id: None,
                splits: None,
                tags: None,
                necessity: None,
                status: None,
            },
        )?;

        // Small KHQR income into Wing Bank KHR so second provider shows real activity
        post_tx(
            conn,
            DemoTx {
                tx_type: "income",
                account_id: &wing_khr.id,
                currency: "KHR",
                amount: "180000.00",
                occurred_on: recent_day(today, 4, first_date),
                title: "Weekend Design Task (Wing)",
                category_id: &cat_freelance,
                necessity: "important",
                tags: &["wing", "khr"],
                status: "completed",
                merchant: Some("Local Client"),
            },
        )?;

        // ------------------------------------------------------------------
        // Budgets (Weekly, Monthly, Custom, and 1 closed Past budget)
        // ------------------------------------------------------------------
        let month_start = date_in_month(today, 0, 1).format("%Y-%m-%d").to_string();
        for (name, cat_id, amount, currency, rollover, flexible) in [
            (
                "Housing & Rent",
                &cat_housing,
                "750.00",
                "USD",
                false,
                false,
            ),
            ("Groceries", &cat_groceries, "450.00", "USD", true, true),
            ("Dining & Coffee", &cat_dining, "220.00", "USD", false, true),
            (
                "Transport & Fuel",
                &cat_transport,
                "180.00",
                "USD",
                true,
                true,
            ),
            (
                "Shopping & Gear",
                &cat_shopping,
                "250.00",
                "USD",
                false,
                true,
            ),
            (
                "KHR Market Budget",
                &cat_groceries,
                "400000.00",
                "KHR",
                false,
                true,
            ),
        ] {
            create_budget(
                conn,
                CreateBudgetInput {
                    name: name.into(),
                    category_id: cat_id.clone(),
                    amount: amount.into(),
                    currency: currency.into(),
                    period_type: Some("monthly".into()),
                    display_period_kind: Some("monthly".into()),
                    is_recurring: Some(true),
                    custom_period_id: None,
                    rollover_enabled: Some(rollover),
                    rollover_cap: if rollover { Some("60.00".into()) } else { None },
                    is_flexible: Some(flexible),
                    warn_at_percent: Some("80".into()),
                    alert_at_percent: Some("100".into()),
                    starts_on: Some(month_start.clone()),
                    ends_on: None,
                },
            )?;
        }

        let trip_period = create_financial_period(
            conn,
            CreateFinancialPeriodInput {
                name: "Siem Reap Weekend Trip".into(),
                kind: Some("custom".into()),
                start_date: date_in_month(today, 0, 1).format("%Y-%m-%d").to_string(),
                end_date: (today + Duration::days(14)).format("%Y-%m-%d").to_string(),
            },
        )?;
        create_budget(
            conn,
            CreateBudgetInput {
                name: "Weekly Coffee Limit".into(),
                category_id: cat_dining.clone(),
                amount: "40.00".into(),
                currency: "USD".into(),
                period_type: Some("weekly".into()),
                display_period_kind: Some("weekly".into()),
                is_recurring: Some(true),
                custom_period_id: None,
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: Some("80".into()),
                alert_at_percent: Some("100".into()),
                starts_on: Some(month_start.clone()),
                ends_on: None,
            },
        )?;
        create_budget(
            conn,
            CreateBudgetInput {
                name: "Siem Reap Trip Budget".into(),
                category_id: cat_shopping.clone(),
                amount: "180.00".into(),
                currency: "USD".into(),
                period_type: Some("custom".into()),
                display_period_kind: Some("custom".into()),
                is_recurring: Some(false),
                custom_period_id: Some(trip_period.id),
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: Some("80".into()),
                alert_at_percent: Some("100".into()),
                starts_on: Some(month_start.clone()),
                ends_on: None,
            },
        )?;
        let past_budget = create_budget(
            conn,
            CreateBudgetInput {
                name: "Past Month Dining".into(),
                category_id: cat_dining.clone(),
                amount: "260.00".into(),
                currency: "USD".into(),
                period_type: Some("monthly".into()),
                display_period_kind: Some("monthly".into()),
                is_recurring: Some(true),
                custom_period_id: None,
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: Some("80".into()),
                alert_at_percent: Some("100".into()),
                starts_on: Some(date_in_month(today, 1, 1).format("%Y-%m-%d").to_string()),
                ends_on: None,
            },
        )?;
        let _ = close_budget_period(conn, &past_budget.id, None);

        // ------------------------------------------------------------------
        // Savings Goals (Bank Savings, Goal Promise, and Piggy Bank)
        // ------------------------------------------------------------------
        create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Emergency Cushion".into(),
                target_amount: "9000.00".into(),
                currency: "USD".into(),
                target_date: Some((today + Duration::days(365)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(emergency_vault.id.clone()),
                strategy: Some("linked_account".into()),
                saving_method: Some("bank_savings".into()),
                bank_fee_percent: Some("0".into()),
                funding_mode: Some("from_system".into()),
                notes: Some("Tracks dedicated Emergency Reserve account".into()),
            },
        )?;

        let trip_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Japan Autumn Trip".into(),
                target_amount: "2400.00".into(),
                currency: "USD".into(),
                target_date: Some((today + Duration::days(240)).format("%Y-%m-%d").to_string()),
                linked_account_id: None,
                strategy: Some("earmark".into()),
                saving_method: Some("earmark".into()),
                bank_fee_percent: None,
                funding_mode: Some("from_system".into()),
                notes: Some("Flights, rail pass, and Kyoto lodging".into()),
            },
        )?;
        record_savings_contribution(
            conn,
            &trip_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "1450.00".into(),
                account_id: aba_usd.id.clone(),
                transfer_transaction_id: None,
                occurred_on: Some(date_in_month(today, 1, 18).format("%Y-%m-%d").to_string()),
                note: Some("Reserved bonus & travel fund".into()),
                loss_amount: None,
            },
        )?;

        let laptop_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Workstation Display Upgrade".into(),
                target_amount: "1500.00".into(),
                currency: "USD".into(),
                target_date: Some((today + Duration::days(120)).format("%Y-%m-%d").to_string()),
                linked_account_id: None,
                strategy: Some("earmark".into()),
                saving_method: Some("earmark".into()),
                bank_fee_percent: None,
                funding_mode: Some("from_system".into()),
                notes: Some("HiDPI monitor & USB-C dock".into()),
            },
        )?;
        record_savings_contribution(
            conn,
            &laptop_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "1050.00".into(),
                account_id: aba_usd.id.clone(),
                transfer_transaction_id: None,
                occurred_on: Some(date_in_month(today, 0, 9).format("%Y-%m-%d").to_string()),
                note: Some("Monthly hardware reserve".into()),
                loss_amount: None,
            },
        )?;

        let khr_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Khmer New Year Piggy Bank".into(),
                target_amount: "2000000.00".into(),
                currency: "KHR".into(),
                target_date: Some((today + Duration::days(110)).format("%Y-%m-%d").to_string()),
                linked_account_id: None,
                strategy: Some("earmark".into()),
                saving_method: Some("piggy_bank".into()),
                bank_fee_percent: None,
                funding_mode: Some("direct_opening".into()),
                notes: Some("Physical Riel cash box for Khmer New Year".into()),
            },
        )?;
        record_savings_contribution(
            conn,
            &khr_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "1200000.00".into(),
                account_id: aba_khr.id.clone(),
                transfer_transaction_id: None,
                occurred_on: Some(date_in_month(today, 0, 7).format("%Y-%m-%d").to_string()),
                note: Some("Set aside from workshop fee".into()),
                loss_amount: None,
            },
        )?;

        // ------------------------------------------------------------------
        // Borrow & Lend (0% friendly loans BOTH ways + 1 optional bank loan)
        // ------------------------------------------------------------------
        let mom_borrow = create_liability(
            conn,
            CreateLiabilityInput {
                name: "Borrowed from Mom".into(),
                direction: Some("borrow".into()),
                original_principal: "350.00".into(),
                currency: "USD".into(),
                liability_type: Some("family_loan".into()),
                interest_rate: None,
                interest_type: Some("none".into()),
                lender: Some("Mom".into()),
                due_day: Some(25),
                next_due_date: Some((today + Duration::days(20)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(aba_usd.id.clone()),
                funding_mode: Some("direct_opening".into()),
                initial_disbursement_account_id: None,
                disbursement_date: None,
                notes: Some("0% friendly family borrow — pay back anytime".into()),
            },
        )?;
        record_debt_repayment(
            conn,
            &mom_borrow.id,
            RecordRepaymentInput {
                paying_account_id: aba_usd.id.clone(),
                principal_amount: "100.00".into(),
                interest_amount: Some("0.00".into()),
                fee_amount: Some("0.00".into()),
                paid_on: Some(date_in_month(today, 0, 6).format("%Y-%m-%d").to_string()),
                note: Some("First partial return to Mom".into()),
            },
        )?;

        create_liability(
            conn,
            CreateLiabilityInput {
                name: "Lunch & Moto Repair — Dara".into(),
                direction: Some("lend".into()),
                original_principal: "120.00".into(),
                currency: "USD".into(),
                liability_type: Some("family_loan".into()),
                interest_rate: None,
                interest_type: Some("none".into()),
                lender: Some("Dara".into()),
                due_day: None,
                next_due_date: Some((today + Duration::days(15)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(aba_usd.id.clone()),
                funding_mode: Some("direct_opening".into()),
                initial_disbursement_account_id: None,
                disbursement_date: None,
                notes: Some("0% friendly lend — waiting for Dara to pay back".into()),
            },
        )?;

        let sokha_lend = create_liability(
            conn,
            CreateLiabilityInput {
                name: "Urgent Cash — Sokha".into(),
                direction: Some("lend".into()),
                original_principal: "200000.00".into(),
                currency: "KHR".into(),
                liability_type: Some("family_loan".into()),
                interest_rate: None,
                interest_type: Some("none".into()),
                lender: Some("Sokha".into()),
                due_day: None,
                next_due_date: Some((today + Duration::days(10)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(cash_khr.id.clone()),
                funding_mode: Some("direct_opening".into()),
                initial_disbursement_account_id: None,
                disbursement_date: None,
                notes: Some("0% friendly lend in Riel — Sokha returned 50,000 KHR".into()),
            },
        )?;
        record_debt_repayment(
            conn,
            &sokha_lend.id,
            RecordRepaymentInput {
                paying_account_id: cash_khr.id.clone(),
                principal_amount: "50000.00".into(),
                interest_amount: Some("0.00".into()),
                fee_amount: Some("0.00".into()),
                paid_on: Some(
                    recent_day(today, 2, first_date)
                        .format("%Y-%m-%d")
                        .to_string(),
                ),
                note: Some("Sokha returned 50,000 KHR cash".into()),
            },
        )?;

        let moto_loan = create_liability(
            conn,
            CreateLiabilityInput {
                name: "Honda Moto Installment".into(),
                direction: Some("borrow".into()),
                original_principal: "1800.00".into(),
                currency: "USD".into(),
                liability_type: Some("personal_loan".into()),
                interest_rate: Some("7.5".into()),
                interest_type: Some("compound".into()),
                lender: Some("ACLEDA Finance".into()),
                due_day: Some(15),
                next_due_date: Some((today + Duration::days(14)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(aba_usd.id.clone()),
                funding_mode: Some("from_system".into()),
                initial_disbursement_account_id: Some(aba_usd.id.clone()),
                disbursement_date: Some(date_in_month(today, 3, 2).format("%Y-%m-%d").to_string()),
                notes: Some("24-month fixed installment loan".into()),
            },
        )?;
        for back in [2, 1, 0] {
            let p_start = date_in_month(today, back + 1, 1)
                .format("%Y-%m-%d")
                .to_string();
            let p_end = date_in_month(today, back, 1).format("%Y-%m-%d").to_string();
            record_accrued_interest(
                conn,
                &moto_loan.id,
                RecordAccruedInterestInput {
                    amount: Some("11.25".into()),
                    period_start: p_start,
                    period_end: p_end,
                    note: Some("Monthly accrued interest".into()),
                },
            )?;
            record_debt_repayment(
                conn,
                &moto_loan.id,
                RecordRepaymentInput {
                    paying_account_id: aba_usd.id.clone(),
                    principal_amount: "150.00".into(),
                    interest_amount: Some("11.25".into()),
                    fee_amount: Some("1.00".into()),
                    paid_on: Some(
                        date_in_month(today, back, 12)
                            .format("%Y-%m-%d")
                            .to_string(),
                    ),
                    note: Some("Scheduled monthly installment".into()),
                },
            )?;
        }

        // ------------------------------------------------------------------
        // Recurring obligations (Safe-to-Spend Waterfall)
        // ------------------------------------------------------------------
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Next Month Rent Reserve".into(),
                kind: Some("bill".into()),
                amount: "750.00".into(),
                currency_code: "USD".into(),
                account: Some(aba_usd.id.clone()),
                category: Some(cat_housing),
                cadence: Some("monthly".into()),
                next_due_date: (today + Duration::days(18)).format("%Y-%m-%d").to_string(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: Some("Reserved in Safe-to-Spend horizon".into()),
            },
        )?;
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Fiber & Mobile Bundle".into(),
                kind: Some("subscription".into()),
                amount: "45.00".into(),
                currency_code: "USD".into(),
                account: Some(aba_usd.id.clone()),
                category: Some(cat_subs),
                cadence: Some("monthly".into()),
                next_due_date: (today + Duration::days(10)).format("%Y-%m-%d").to_string(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: None,
            },
        )?;
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Monthly ETF Auto-Save".into(),
                kind: Some("savings_plan".into()),
                amount: "350.00".into(),
                currency_code: "USD".into(),
                account: Some(aba_usd.id.clone()),
                category: None,
                cadence: Some("monthly".into()),
                next_due_date: (today + Duration::days(20)).format("%Y-%m-%d").to_string(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: Some("Automated monthly investment plan".into()),
            },
        )?;

        // Emergency Fund config
        update_emergency_fund_config(
            conn,
            UpdateEmergencyFundConfigInput {
                target_months: Some(6),
                designated_account_id: Some(Some(emergency_vault.id)),
                designated_goal_id: None,
                monthly_expense_override: None,
                clear_override: Some(true),
                currency_code: Some("USD".into()),
            },
        )?;

        // Materialize historical Net Worth snapshots across all 13 months
        for back in (0..=MONTHS_BACK).rev() {
            let (year, month) = shift_month_back(today, back);
            let snap_date = if back == 0 {
                today
            } else {
                month_end(year, month)?
            };
            let _ = get_net_worth(
                conn,
                Some("USD"),
                Some(&snap_date.format("%Y-%m-%d").to_string()),
            )?;
        }

        // Evaluate notifications & reconcile entire double-entry ledger
        let _ = evaluate_notifications(conn)?;
        let recon = reconcile_ledger(conn)?;
        if !recon.balanced {
            return Err(AppError::Internal(format!(
                "Seeded ledger reconciliation failed: {:?}",
                recon.drift_details
            )));
        }

        let dash = get_dashboard(
            conn,
            &DashboardParams {
                currency: Some("USD".into()),
                ..Default::default()
            },
        )?;
        let nw_history = get_net_worth_history(conn, Some("USD"), None, None, Some("month"))?;
        let cf_rep = get_cash_flow_report(
            conn,
            &ReportParams {
                start: Some(first_date.format("%Y-%m-%d").to_string()),
                end: Some(today.format("%Y-%m-%d").to_string()),
                currency: Some("USD".into()),
                kind: None,
                granularity: Some("month".into()),
            },
        )?;

        println!("============================================================");
        println!("XakuFinance FRESH DEV Demo Seed Completed (Isolated DEV DB)");
        println!("============================================================");
        println!("DEV Data dir     : {} (production DB untouched!)", root.display());
        println!("Workspace        : Xaku Demo Workspace (USD + KHR)");
        println!(
            "Money Accounts   : 10 (ABA USD/KHR, Wing KHR, Card USD/KHR, Cash USD/KHR, Emergency, Portfolio, Visa)"
        );
        println!("Budgets          : 9 (Weekly, Monthly, Custom Trip, Closed Past Month)");
        println!("Borrow & Lend    : 4 (Mom 0% borrow, Dara 0% lend, Sokha 0% KHR w/ 50k returned, Honda loan)");
        println!(
            "Savings Goals    : 4 (Bank Savings, Goal Promise x2, Piggy Bank KHR)"
        );
        println!(
            "Ledger entries   : {} balanced (0 drift)",
            recon.checked_entries
        );
        println!(
            "Converted total  : {} {}",
            dash.converted_total.amount, dash.converted_total.currency
        );
        println!(
            "Net worth        : {} {} ({} monthly snapshots)",
            dash.net_worth.amount,
            dash.net_worth.currency,
            nw_history.series.len()
        );
        println!(
            "Safe-to-Spend    : {} {}",
            dash.safe_to_spend.display, dash.safe_to_spend.currency
        );
        println!(
            "13-Mo CashFlow   : Income {} | Expense {} | Net {} ({} buckets)",
            cf_rep
                .totals
                .get("inflows")
                .map(String::as_str)
                .unwrap_or("0.00"),
            cf_rep
                .totals
                .get("outflows")
                .map(String::as_str)
                .unwrap_or("0.00"),
            cf_rep
                .totals
                .get("net_cash_flow")
                .map(String::as_str)
                .unwrap_or("0.00"),
            cf_rep.series.len(),
        );
        println!("============================================================");

        Ok(())
    })
}
