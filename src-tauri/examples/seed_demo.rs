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
use xakufinance_lib::domain::budgets::{create_budget, CreateBudgetInput};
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
use xakufinance_lib::domain::transactions::{create_transaction, CreateTransactionInput};
use xakufinance_lib::domain::transfers::{create_transfer, CreateTransferInput};
use xakufinance_lib::errors::{AppError, AppResult};
use xakufinance_lib::security::keystore::KeyStore;

fn resolve_data_dir() -> AppResult<PathBuf> {
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--data-dir" {
            if let Some(val) = args.next() {
                return Ok(PathBuf::from(val));
            }
            return Err(AppError::validation("--data-dir requires a path argument"));
        }
    }
    let local_app_data = std::env::var_os("LOCALAPPDATA")
        .ok_or_else(|| AppError::Internal("LOCALAPPDATA environment variable is not set".into()))?;
    Ok(PathBuf::from(local_app_data).join("com.xakuprojects.xakufinance"))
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
    let root = resolve_data_dir()?;
    let paths = AppPaths::from_root(root.clone())?;
    let keystore = KeyStore::os_default();
    let db = DatabaseManager::open(paths, &keystore)?;

    if db.get_bootstrap_workspace()?.is_some() {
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
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )?;

    let today = Utc::now().date_naive();
    let opened_on = date_in_month(today, 6, 1).format("%Y-%m-%d").to_string();

    let fx_rates = [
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

        // 5 multi-currency asset & liability accounts
        let checking = create_account(
            conn,
            CreateAccountInput {
                name: "ABA Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Primary daily USD checking account".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(1),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("2650.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let wallet_khr = create_account(
            conn,
            CreateAccountInput {
                name: "Wing KHR Wallet".into(),
                account_type: "cash".into(),
                storage_group: None,
                currency: "KHR".into(),
                nature: Some("asset".into()),
                description: Some("Daily Riel cash & mobile wallet".into()),
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: Some(2),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("2400000.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let emergency_vault = create_account(
            conn,
            CreateAccountInput {
                name: "Emergency Reserve".into(),
                account_type: "savings".into(),
                storage_group: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Dedicated 6-month safety cushion".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: Some(3),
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
                storage_group: None,
                currency: "USD".into(),
                nature: Some("asset".into()),
                description: Some("Long-term broad market holdings".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: Some(4),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("3500.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        let visa = create_account(
            conn,
            CreateAccountInput {
                name: "Visa Signature".into(),
                account_type: "credit_card".into(),
                storage_group: None,
                currency: "USD".into(),
                nature: Some("liability".into()),
                description: Some("Rewards credit card for travel & dining".into()),
                is_spendable: Some(false),
                allows_negative_balance: Some(true),
                display_order: Some(5),
                opened_on: Some(opened_on.clone()),
                opening_balance: Some("480.00".into()),
                opening_balance_date: Some(opened_on.clone()),
            },
        )?;

        // Categories (reuse seeded ones + add rich extras)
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

        // 7 months of dynamic cashflow profiles (months_back = 6 down to 0)
        // Guarantees expressive waves, spikes, and positive growth in Net Worth, Income, and Expense.
        struct MonthPlan {
            back: i32,
            salary: &'static str,
            freelance: &'static str,
            dividends: &'static str,
            khr_side: &'static str,
            groceries: &'static str,
            khr_market: &'static str,
            dining: &'static str,
            transport: &'static str,
            utilities: &'static str,
            health: &'static str,
            shopping: &'static str,
            subs: &'static str,
        }

        let months = [
            MonthPlan {
                back: 6,
                salary: "3750.00",
                freelance: "420.00",
                dividends: "110.00",
                khr_side: "680000.00",
                groceries: "265.00",
                khr_market: "240000.00",
                dining: "165.00",
                transport: "92.00",
                utilities: "128.00",
                health: "45.00",
                shopping: "145.00",
                subs: "42.00",
            },
            MonthPlan {
                back: 5,
                salary: "3750.00",
                freelance: "840.00",
                dividends: "124.00",
                khr_side: "790000.00",
                groceries: "290.00",
                khr_market: "210000.00",
                dining: "215.00",
                transport: "118.00",
                utilities: "136.00",
                health: "285.00",
                shopping: "190.00",
                subs: "42.00",
            },
            MonthPlan {
                back: 4,
                salary: "3900.00",
                freelance: "310.00",
                dividends: "135.00",
                khr_side: "620000.00",
                groceries: "310.00",
                khr_market: "280000.00",
                dining: "180.00",
                transport: "144.00",
                utilities: "154.00",
                health: "60.00",
                shopping: "340.00",
                subs: "45.00",
            },
            MonthPlan {
                back: 3,
                salary: "3900.00",
                freelance: "1050.00",
                dividends: "142.00",
                khr_side: "940000.00",
                groceries: "275.00",
                khr_market: "250000.00",
                dining: "195.00",
                transport: "105.00",
                utilities: "132.00",
                health: "75.00",
                shopping: "160.00",
                subs: "45.00",
            },
            MonthPlan {
                back: 2,
                salary: "4150.00",
                freelance: "560.00",
                dividends: "158.00",
                khr_side: "820000.00",
                groceries: "305.00",
                khr_market: "295000.00",
                dining: "248.00",
                transport: "130.00",
                utilities: "148.00",
                health: "190.00",
                shopping: "260.00",
                subs: "48.00",
            },
            MonthPlan {
                back: 1,
                salary: "4150.00",
                freelance: "1240.00",
                dividends: "168.00",
                khr_side: "1100000.00",
                groceries: "330.00",
                khr_market: "320000.00",
                dining: "272.00",
                transport: "112.00",
                utilities: "142.00",
                health: "55.00",
                shopping: "410.00",
                subs: "48.00",
            },
            MonthPlan {
                back: 0,
                salary: "4350.00",
                freelance: "720.00",
                dividends: "180.00",
                khr_side: "860000.00",
                groceries: "295.00",
                khr_market: "260000.00",
                dining: "245.00",
                transport: "96.00",
                utilities: "115.00",
                health: "120.00",
                shopping: "178.00",
                subs: "48.00",
            },
        ];

        for m in &months {
            post_tx(
                conn,
                DemoTx {
                    tx_type: "income",
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.salary,
                    occurred_on: date_in_month(today, m.back, 1),
                    title: "Monthly Payroll Direct Deposit",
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
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.freelance,
                    occurred_on: date_in_month(today, m.back, 10),
                    title: "Product Advisory Retainer",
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
                    title: "ETF Quarterly / Monthly Distribution",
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
                    account_id: &wallet_khr.id,
                    currency: "KHR",
                    amount: m.khr_side,
                    occurred_on: date_in_month(today, m.back, 6),
                    title: "Local Workshop Honorarium (KHR)",
                    category_id: &cat_freelance,
                    necessity: "important",
                    tags: &["khr", "work"],
                    status: "completed",
                    merchant: Some("Phnom Penh Co-Lab"),
                },
            )?;

            // Monthly fixed & variable expenses
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &checking.id,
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
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.groceries,
                    occurred_on: date_in_month(today, m.back, 5),
                    title: "Supermarket & Fresh Produce",
                    category_id: &cat_groceries,
                    necessity: "essential",
                    tags: &["food"],
                    status: "completed",
                    merchant: Some("Aeon Supermarket"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &wallet_khr.id,
                    currency: "KHR",
                    amount: m.khr_market,
                    occurred_on: date_in_month(today, m.back, 7),
                    title: "Morning Market Groceries",
                    category_id: &cat_groceries,
                    necessity: "essential",
                    tags: &["food", "khr"],
                    status: "completed",
                    merchant: Some("Russian Market"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &visa.id,
                    currency: "USD",
                    amount: m.dining,
                    occurred_on: date_in_month(today, m.back, 9),
                    title: "Coffee Roasters & Dinner Out",
                    category_id: &cat_dining,
                    necessity: "lifestyle",
                    tags: &["food", "social"],
                    status: "completed",
                    merchant: Some("Brown Coffee & Bistro"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.transport,
                    occurred_on: date_in_month(today, m.back, 11),
                    title: "City Transit & Fuel Top-up",
                    category_id: &cat_transport,
                    necessity: "essential",
                    tags: &["commute"],
                    status: "completed",
                    merchant: Some("PassApp / Total"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.utilities,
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
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.health,
                    occurred_on: date_in_month(today, m.back, 12),
                    title: "Pharmacy & Dental Checkup",
                    category_id: &cat_health,
                    necessity: "important",
                    tags: &["health"],
                    status: "completed",
                    merchant: Some("Ucare Pharmacy"),
                },
            )?;
            post_tx(
                conn,
                DemoTx {
                    tx_type: "expense",
                    account_id: &visa.id,
                    currency: "USD",
                    amount: m.shopping,
                    occurred_on: date_in_month(today, m.back, 13),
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
                    account_id: &checking.id,
                    currency: "USD",
                    amount: m.subs,
                    occurred_on: date_in_month(today, m.back, 4),
                    title: "Cloud Storage, Music & Dev Tools",
                    category_id: &cat_subs,
                    necessity: "lifestyle",
                    tags: &["fixed", "software"],
                    status: "completed",
                    merchant: Some("Apple / JetBrains"),
                },
            )?;

            // Credit card statement settlement each month to keep Visa balance healthy
            create_transfer(
                conn,
                CreateTransferInput {
                    source_account_id: checking.id.clone(),
                    destination_account_id: visa.id.clone(),
                    source_amount: "320.00".into(),
                    destination_amount: Some("320.00".into()),
                    rate: Some("1.0".into()),
                    reference_rate: None,
                    transfer_fee: None,
                    transfer_fee_category_id: None,
                    conversion_fee_category_id: None,
                    occurred_on: date_in_month(today, m.back, 14)
                        .format("%Y-%m-%d")
                        .to_string(),
                    notes: Some("Monthly Visa balance payment".into()),
                },
            )?;
        }

        // Pending current-month bills & automated investments
        post_tx(
            conn,
            DemoTx {
                tx_type: "expense",
                account_id: &checking.id,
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
                source_account_id: checking.id.clone(),
                destination_account_id: wallet_khr.id.clone(),
                source_amount: "250.00".into(),
                destination_amount: Some("1025000.00".into()),
                rate: Some("4100".into()),
                reference_rate: Some("4100".into()),
                transfer_fee: Some("1.50".into()),
                transfer_fee_category_id: Some(cat_utilities.clone()),
                conversion_fee_category_id: None,
                occurred_on: date_in_month(today, 1, 15).format("%Y-%m-%d").to_string(),
                notes: Some("FX conversion to Wing KHR Wallet".into()),
            },
        )?;

        create_transfer(
            conn,
            CreateTransferInput {
                source_account_id: checking.id.clone(),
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

        // Current-month Budgets (mix of healthy, near-threshold, and over-budget)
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
                "200.00",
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

        // Savings Goals (linked account + earmark allocations)
        create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Emergency Cushion".into(),
                target_amount: "9000.00".into(),
                currency: "USD".into(),
                target_date: Some((today + Duration::days(365)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(emergency_vault.id.clone()),
                strategy: Some("linked_account".into()),
                notes: Some("Tracks dedicated Emergency Reserve savings account".into()),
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
                notes: Some("Flights, rail pass, and Kyoto lodging reserve".into()),
            },
        )?;
        record_savings_contribution(
            conn,
            &trip_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "1450.00".into(),
                account_id: checking.id.clone(),
                transfer_transaction_id: None,
                occurred_on: Some(date_in_month(today, 1, 18).format("%Y-%m-%d").to_string()),
                note: Some("Reserved bonus & Q4 travel allocation".into()),
            },
        )?;

        let desk_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Workstation Display Upgrade".into(),
                target_amount: "1500.00".into(),
                currency: "USD".into(),
                target_date: Some((today + Duration::days(120)).format("%Y-%m-%d").to_string()),
                linked_account_id: None,
                strategy: Some("earmark".into()),
                notes: Some("HiDPI monitor & Thunderbolt dock".into()),
            },
        )?;
        record_savings_contribution(
            conn,
            &desk_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "1050.00".into(),
                account_id: checking.id.clone(),
                transfer_transaction_id: None,
                occurred_on: Some(date_in_month(today, 0, 9).format("%Y-%m-%d").to_string()),
                note: Some("Monthly hardware reserve".into()),
            },
        )?;

        // Personal Auto Loan with disbursement, accrued interest, and 3 repayments
        let loan = create_liability(
            conn,
            CreateLiabilityInput {
                name: "Honda Civic Loan".into(),
                direction: None,
                original_principal: "4200.00".into(),
                currency: "USD".into(),
                liability_type: Some("personal_loan".into()),
                interest_rate: Some("7.5".into()),
                interest_type: Some("compound".into()),
                lender: Some("ACLEDA Auto Finance".into()),
                due_day: Some(15),
                next_due_date: Some((today + Duration::days(14)).format("%Y-%m-%d").to_string()),
                linked_account_id: Some(checking.id.clone()),
                initial_disbursement_account_id: Some(checking.id.clone()),
                disbursement_date: Some(date_in_month(today, 3, 2).format("%Y-%m-%d").to_string()),
                notes: Some("36-month fixed installment schedule".into()),
            },
        )?;

        for back in [2, 1, 0] {
            let p_start = date_in_month(today, back + 1, 1)
                .format("%Y-%m-%d")
                .to_string();
            let p_end = date_in_month(today, back, 1).format("%Y-%m-%d").to_string();
            record_accrued_interest(
                conn,
                &loan.id,
                RecordAccruedInterestInput {
                    amount: Some("24.50".into()),
                    period_start: p_start,
                    period_end: p_end,
                    note: Some("Monthly accrued loan interest".into()),
                },
            )?;
            record_debt_repayment(
                conn,
                &loan.id,
                RecordRepaymentInput {
                    paying_account_id: checking.id.clone(),
                    principal_amount: "320.00".into(),
                    interest_amount: Some("24.50".into()),
                    fee_amount: Some("2.00".into()),
                    paid_on: Some(
                        date_in_month(today, back, 12)
                            .format("%Y-%m-%d")
                            .to_string(),
                    ),
                    note: Some("Scheduled monthly installment".into()),
                },
            )?;
        }

        // Upcoming recurring obligations for Safe-to-Spend Waterfall breakdown
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Next Month Rent Reserve".into(),
                kind: Some("bill".into()),
                amount: "750.00".into(),
                currency_code: "USD".into(),
                account: Some(checking.id.clone()),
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
                account: Some(checking.id.clone()),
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
                name: "Monthly Index Auto-Save".into(),
                kind: Some("savings_plan".into()),
                amount: "350.00".into(),
                currency_code: "USD".into(),
                account: Some(checking.id.clone()),
                category: None,
                cadence: Some("monthly".into()),
                next_due_date: (today + Duration::days(20)).format("%Y-%m-%d").to_string(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: Some("Automated monthly ETF transfer plan".into()),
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

        // Materialize historical Net Worth snapshots across all 7 months
        for back in (0..=6).rev() {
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
                start: Some(date_in_month(today, 6, 1).format("%Y-%m-%d").to_string()),
                end: Some(today.format("%Y-%m-%d").to_string()),
                currency: Some("USD".into()),
                kind: None,
                granularity: Some("month".into()),
            },
        )?;

        println!("============================================================");
        println!("XakuFinance Demo Seed Completed Successfully");
        println!("============================================================");
        println!("Data directory   : {}", root.display());
        println!("Workspace        : Xaku Demo Workspace (USD + KHR)");
        println!("Accounts         : 5 (Checking, Wing KHR, Emergency, Portfolio, Visa)");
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
            "7-Month CashFlow : Income {} | Expense {} | Net {} ({} buckets)",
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
