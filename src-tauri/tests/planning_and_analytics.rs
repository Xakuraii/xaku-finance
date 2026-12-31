use chrono::Utc;
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, CreateAccountInput};
use xakufinance_lib::domain::analytics::{
    create_recurring_obligation, get_daily_allowance, get_emergency_fund_status, get_net_worth,
    get_safe_to_spend, update_emergency_fund_config, CreateRecurringObligationInput,
    UpdateEmergencyFundConfigInput,
};
use xakufinance_lib::domain::budgets::{
    close_budget_period, create_budget, get_budget_overview, list_budgets, CreateBudgetInput,
};
use xakufinance_lib::domain::categories::{create_category, list_categories, CreateCategoryInput};
use xakufinance_lib::domain::currency::{
    upsert_currency, upsert_exchange_rate, UpsertCurrencyInput, UpsertExchangeRateInput,
};
use xakufinance_lib::domain::dashboard::{get_dashboard, DashboardParams};
use xakufinance_lib::domain::debts::{
    create_liability, get_debt_projection, record_accrued_interest, record_debt_repayment,
    CreateLiabilityInput, RecordAccruedInterestInput, RecordRepaymentInput,
};
use xakufinance_lib::domain::insights::get_insights;
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::notifications::{
    evaluate_notifications, list_notifications, update_notification_preferences,
    ListNotificationsParams, UpdateNotificationPreferenceInput,
};
use xakufinance_lib::domain::reports::{
    get_cash_flow_report, get_expense_report, get_income_report, ReportParams,
};
use xakufinance_lib::domain::savings::{
    create_savings_goal, get_savings_projection, list_savings_goals, record_savings_contribution,
    CreateSavingsGoalInput, RecordContributionInput,
};
use xakufinance_lib::domain::settings::{get_workspace_summary, reset_local_data};
use xakufinance_lib::domain::transactions::{
    archive_transaction, create_transaction, CreateTransactionInput,
};
use xakufinance_lib::security::applock::{
    disable_app_lock, lock_app_now, set_app_lock, unlock_app, AppLockState, SetAppLockInput,
};
use xakufinance_lib::security::keystore::KeyStore;

fn setup_db() -> (TempDir, DatabaseManager) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        "Planning Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init ws");
    (temp, db)
}

#[test]
fn budget_lifecycle_rollover_cap_and_single_currency_overview() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acct = create_account(
            conn,
            CreateAccountInput {
                name: "Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("1000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let acct_khr = create_account(
            conn,
            CreateAccountInput {
                name: "KHR Wallet".into(),
                account_type: "cash".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "KHR".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("400000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let cats = list_categories(conn, false, Some("expense"))?;
        let groceries = cats.iter().find(|c| c.name == "Groceries").unwrap().clone();
        let dining = cats.iter().find(|c| c.name == "Dining").unwrap().clone();

        let sub_coffee = create_category(
            conn,
            CreateCategoryInput {
                name: "Coffee Shops".into(),
                kind: "expense".into(),
                parent_id: Some(dining.id.clone()),
                icon: None,
                color: None,
                sort_order: None,
            },
        )?;

        let today = Utc::now().date_naive();
        let start_str = format!("{}-{:02}-01", today.year(), today.month());
        let tx_date = today.format("%Y-%m-%d").to_string();

        // Spend $40 on subcategory Coffee Shops -> rolls up into Dining budget.
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id.clone(),
                amount: "40.00".into(),
                currency: Some("USD".into()),
                occurred_on: tx_date.clone(),
                title: "Latte".into(),
                category_id: Some(sub_coffee.id),
                splits: None,
                tags: None,
                necessity: Some("lifestyle".into()),
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        // Also spend 50000 KHR on Groceries in KHR budget to prove USD overview doesn't raw-mix KHR.
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct_khr.id,
                amount: "50000.00".into(),
                currency: Some("KHR".into()),
                occurred_on: tx_date,
                title: "Phnom Penh Market".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: Some("essential".into()),
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        let b_dining = create_budget(
            conn,
            CreateBudgetInput {
                name: "Dining Out".into(),
                category_id: dining.id,
                amount: "200.00".into(),
                currency: "USD".into(),
                period_type: Some("monthly".into()),
                display_period_kind: None,
                is_recurring: None,
                custom_period_id: None,
                rollover_enabled: Some(true),
                rollover_cap: Some("50.00".into()),
                is_flexible: Some(true),
                warn_at_percent: Some("80".into()),
                alert_at_percent: Some("100".into()),
                starts_on: Some(start_str.clone()),
                ends_on: None,
            },
        )?;
        let _b_khr = create_budget(
            conn,
            CreateBudgetInput {
                name: "KHR Groceries".into(),
                category_id: groceries.id,
                amount: "200000.00".into(),
                currency: "KHR".into(),
                period_type: Some("monthly".into()),
                display_period_kind: None,
                is_recurring: None,
                custom_period_id: None,
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: None,
                alert_at_percent: None,
                starts_on: Some(start_str),
                ends_on: None,
            },
        )?;

        // Defect #4 guard: overview in USD includes ONLY USD budget ($200), not KHR (200000).
        let overview = get_budget_overview(conn, None)?;
        assert_eq!(overview.currency, "USD");
        assert_eq!(overview.total_budgeted, "200.00");
        assert_eq!(overview.total_spent, "40.00");
        assert_eq!(overview.total_remaining, "160.00");

        // Close current period: remaining = $160, rollover capped at $50.00.
        let closed = close_budget_period(conn, &b_dining.id, None)?;
        assert_eq!(closed.status, "closed");
        assert_eq!(closed.rollover_out, "50.00");

        let refreshed = list_budgets(conn, false)?;
        let next_dining = refreshed.iter().find(|b| b.id == b_dining.id).unwrap();
        let next_cp = next_dining.current_period.as_ref().unwrap();
        assert_eq!(next_cp.rollover_in, "50.00");
        assert_eq!(next_cp.total_available, "250.00");
        Ok(())
    })
    .unwrap();
}

use chrono::Datelike;

#[test]
fn savings_linked_account_vs_earmark_and_capacity_enforcement() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let checking = create_account(
            conn,
            CreateAccountInput {
                name: "Main Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("500.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let savings_acct = create_account(
            conn,
            CreateAccountInput {
                name: "High Yield Vault".into(),
                account_type: "savings".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("1200.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;

        let cats = list_categories(conn, false, Some("expense"))?;
        let dining = cats.iter().find(|c| c.name == "Dining").unwrap();
        // Record a $150 pending expense on Main Checking -> available capacity becomes $350.
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: checking.id.clone(),
                amount: "150.00".into(),
                currency: Some("USD".into()),
                occurred_on: Utc::now().date_naive().format("%Y-%m-%d").to_string(),
                title: "Pending Invoice".into(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("pending".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        let linked_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "House Down Payment".into(),
                target_amount: "2000.00".into(),
                currency: "USD".into(),
                target_date: Some("2027-06-01".into()),
                linked_account_id: Some(savings_acct.id),
                strategy: Some("linked_account".into()),
                saving_method: None,
                bank_fee_percent: None,
                funding_mode: None,
                notes: None,
            },
        )?;
        // Linked account strategy tracks account ledger balance ($1200 -> 60%).
        assert_eq!(linked_goal.current_amount, "1200.00");
        assert!((linked_goal.progress_percent - 60.0).abs() < 0.01);

        let earmark_goal = create_savings_goal(
            conn,
            CreateSavingsGoalInput {
                name: "Laptop Fund".into(),
                target_amount: "300.00".into(),
                currency: "USD".into(),
                target_date: Some("2027-01-01".into()),
                linked_account_id: None,
                strategy: Some("earmark".into()),
                saving_method: None,
                bank_fee_percent: None,
                funding_mode: None,
                notes: None,
            },
        )?;

        // Over-allocation check ($400 > $350 net capacity after pending $150) must be blocked!
        let over_err = record_savings_contribution(
            conn,
            &earmark_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "400.00".into(),
                account_id: checking.id.clone(),
                transfer_transaction_id: None,
                occurred_on: None,
                note: None,
                loss_amount: None,
            },
        );
        assert!(over_err.is_err());

        // $300 succeeds and marks goal achieved.
        record_savings_contribution(
            conn,
            &earmark_goal.id,
            RecordContributionInput {
                kind: "earmark".into(),
                amount: "300.00".into(),
                account_id: checking.id,
                transfer_transaction_id: None,
                occurred_on: None,
                note: Some("Funded in full".into()),
                loss_amount: None,
            },
        )?;
        let goals = list_savings_goals(conn, false)?;
        let loaded_earmark = goals.iter().find(|g| g.id == earmark_goal.id).unwrap();
        assert_eq!(loaded_earmark.current_amount, "300.00");
        assert_eq!(loaded_earmark.status, "achieved");

        let proj = get_savings_projection(conn, &linked_goal.id)?;
        assert_eq!(proj.remaining_amount_minor, 80000);
        assert!(proj.required_monthly_contribution.is_some());
        Ok(())
    })
    .unwrap();
}

#[test]
fn debt_disbursement_repayment_interest_and_amortization_projection() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let checking = create_account(
            conn,
            CreateAccountInput {
                name: "Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("500.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;

        // Loan disbursed directly into checking -> Checking rises from $500 to $1500.
        let loan = create_liability(
            conn,
            CreateLiabilityInput {
                name: "Car Loan".into(),
                direction: None,
                original_principal: "1000.00".into(),
                currency: "USD".into(),
                liability_type: Some("personal_loan".into()),
                interest_rate: Some("12.0".into()),
                interest_type: Some("compound".into()),
                lender: Some("Wing Bank".into()),
                due_day: Some(15),
                next_due_date: Some("2026-12-15".into()),
                linked_account_id: None,
                funding_mode: None,
                initial_disbursement_account_id: Some(checking.id.clone()),
                disbursement_date: Some("2026-12-01".into()),
                notes: None,
            },
        )?;
        assert_eq!(loan.outstanding_principal, "1000.00");

        let compound_proj = get_debt_projection(conn, &loan.id, Some("200.00"))?;
        assert!(compound_proj.estimated_months_to_payoff.unwrap() >= 5);
        assert!(compound_proj.total_interest_minor.unwrap() > 0);

        // Accrue $10 interest -> outstanding rises to $1010.00.
        record_accrued_interest(
            conn,
            &loan.id,
            RecordAccruedInterestInput {
                amount: Some("10.00".into()),
                period_start: "2026-12-01".into(),
                period_end: "2026-12-05".into(),
                note: Some("December accrual".into()),
            },
        )?;

        // Repay full $1010 principal + $5 fee -> status becomes paid_off & tx links to JE (Defect #10).
        let repay = record_debt_repayment(
            conn,
            &loan.id,
            RecordRepaymentInput {
                paying_account_id: checking.id,
                principal_amount: "1010.00".into(),
                interest_amount: Some("0.00".into()),
                fee_amount: Some("5.00".into()),
                paid_on: Some("2026-12-06".into()),
                note: Some("Early payoff".into()),
            },
        )?;
        let linked_je: Option<String> = conn.query_row(
            "SELECT current_journal_entry_id FROM txn_transaction WHERE id = ?1;",
            [repay.transaction_id],
            |r| r.get(0),
        )?;
        assert!(linked_je.is_some());

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "Ledger drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn net_worth_snapshot_rate_invalidation_fx_effect_and_no_silent_1_to_1() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        upsert_currency(
            conn,
            UpsertCurrencyInput {
                code: "EUR".into(),
                name: "Euro".into(),
                symbol: "€".into(),
                minor_unit: 2,
                is_active: Some(true),
            },
        )?;

        // $500 asset, $100 credit card liability, 400000 KHR asset, and €100 asset (no EUR rate initially).
        create_account(
            conn,
            CreateAccountInput {
                name: "USD Cash".into(),
                account_type: "cash".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("500.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        create_account(
            conn,
            CreateAccountInput {
                name: "Visa Card".into(),
                account_type: "credit_card".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: Some("liability".into()),
                description: None,
                is_spendable: Some(false),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("100.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        create_account(
            conn,
            CreateAccountInput {
                name: "KHR Bank".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "KHR".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("400000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        create_account(
            conn,
            CreateAccountInput {
                name: "EUR Stash".into(),
                account_type: "cash".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "EUR".into(),
                nature: None,
                description: None,
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("100.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;

        upsert_exchange_rate(
            conn,
            UpsertExchangeRateInput {
                base_currency: "USD".into(),
                quote_currency: "KHR".into(),
                rate: "4000".into(),
                effective_date: "2026-12-01".into(),
                source: Some("manual".into()),
            },
        )?;

        // Day 1: USD ($500) + KHR ($100) - CC ($100) = $500 net worth; EUR omitted w/ conversion_unavailable=true (NEVER 1:1).
        let nw_day1 = get_net_worth(conn, Some("USD"), Some("2026-12-01"))?;
        assert!(nw_day1.conversion_unavailable);
        assert_eq!(nw_day1.assets, "600.00");
        assert_eq!(nw_day1.liabilities, "100.00");
        assert_eq!(nw_day1.net_worth, "500.00");

        // Now add EUR->USD = 1.20 on 2026-12-02 and check cache hit/invalidation & FX effect.
        upsert_exchange_rate(
            conn,
            UpsertExchangeRateInput {
                base_currency: "EUR".into(),
                quote_currency: "USD".into(),
                rate: "1.20".into(),
                effective_date: "2026-12-01".into(),
                source: Some("manual".into()),
            },
        )?;
        let nw_after_rate = get_net_worth(conn, Some("USD"), Some("2026-12-01"))?;
        assert!(!nw_after_rate.conversion_unavailable);
        assert_eq!(nw_after_rate.computed_from, "ledger");
        assert_eq!(nw_after_rate.net_worth, "620.00");

        // Second identical call hits snapshot cache.
        let nw_cached = get_net_worth(conn, Some("USD"), Some("2026-12-01"))?;
        assert_eq!(nw_cached.computed_from, "snapshot");

        // Rate moves on 2026-12-02: EUR -> 1.50 USD => FX effect +$30.00!
        upsert_exchange_rate(
            conn,
            UpsertExchangeRateInput {
                base_currency: "EUR".into(),
                quote_currency: "USD".into(),
                rate: "1.50".into(),
                effective_date: "2026-12-02".into(),
                source: Some("manual".into()),
            },
        )?;
        let nw_day2 = get_net_worth(conn, Some("USD"), Some("2026-12-02"))?;
        assert_eq!(nw_day2.net_worth, "650.00");
        assert_eq!(nw_day2.fx_effect, "30.00");
        Ok(())
    })
    .unwrap();
}

#[test]
fn safe_to_spend_daily_allowance_and_emergency_fund_multi_currency() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        upsert_exchange_rate(
            conn,
            UpsertExchangeRateInput {
                base_currency: "USD".into(),
                quote_currency: "KHR".into(),
                rate: "4000".into(),
                effective_date: "2026-01-01".into(),
                source: Some("manual".into()),
            },
        )?;

        let checking = create_account(
            conn,
            CreateAccountInput {
                name: "Checking".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("1000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let khr_savings = create_account(
            conn,
            CreateAccountInput {
                name: "KHR Emergency Vault".into(),
                account_type: "savings".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "KHR".into(),
                nature: None,
                description: None,
                is_spendable: Some(false),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("4000000.00".into()), // $1000 USD equivalent
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;

        let today_str = Utc::now().date_naive().format("%Y-%m-%d").to_string();
        let cats = list_categories(conn, false, Some("expense"))?;
        let groceries = cats.iter().find(|c| c.name == "Groceries").unwrap().clone();
        let dining = cats.iter().find(|c| c.name == "Dining").unwrap().clone();

        // Defect #7: archived pending tx must NOT deduct from Safe-to-Spend; active pending DOES.
        let archived_pending = create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: checking.id.clone(),
                amount: "500.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "Cancelled Hotel".into(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("pending".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        archive_transaction(conn, &archived_pending.id, "No longer needed")?;

        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: checking.id.clone(),
                amount: "100.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "Pending Electric Bill".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: Some("essential".into()),
                status: Some("pending".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        // Defect #7: Savings plan obligation even if is_reserved=true MUST NOT double-count!
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Auto Savings Plan".into(),
                kind: Some("savings_plan".into()),
                amount: "200.00".into(),
                currency_code: "USD".into(),
                account: Some(checking.id.clone()),
                category: None,
                cadence: Some("monthly".into()),
                next_due_date: today_str.clone(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: None,
            },
        )?;
        create_recurring_obligation(
            conn,
            CreateRecurringObligationInput {
                name: "Internet Bill".into(),
                kind: Some("bill".into()),
                amount: "50.00".into(),
                currency_code: "USD".into(),
                account: Some(checking.id.clone()),
                category: None,
                cadence: Some("monthly".into()),
                next_due_date: today_str.clone(),
                is_reserved: Some(true),
                auto_post: Some(false),
                notes: None,
            },
        )?;

        let sts = get_safe_to_spend(conn, Some("USD"), Some(30))?;
        assert_eq!(sts.components.spendable_balance, "1000.00");
        assert_eq!(sts.components.pending_outflows, "100.00");
        assert_eq!(sts.components.reserved_bills, "50.00");
        assert_eq!(sts.components.planned_savings, "200.00");
        // 1000 - 100 - 50 - 200 = 650 (no double counting!)
        assert_eq!(sts.display, "650.00");

        // Essential expenses across USD ($300) and KHR (1,200,000 KHR = $300) => $600 / 3 = $200/mo.
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: checking.id.clone(),
                amount: "300.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "USD Essential Groceries".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: Some("essential".into()),
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: khr_savings.id.clone(),
                amount: "1200000.00".into(),
                currency: Some("KHR".into()),
                occurred_on: today_str.clone(),
                title: "KHR Essential Clinic".into(),
                category_id: Some(groceries.id.clone()),
                splits: None,
                tags: None,
                necessity: Some("essential".into()),
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        update_emergency_fund_config(
            conn,
            UpdateEmergencyFundConfigInput {
                target_months: Some(3),
                designated_account_id: Some(Some(khr_savings.id)),
                designated_goal_id: None,
                monthly_expense_override: None,
                clear_override: Some(true),
                currency_code: Some("USD".into()),
            },
        )?;
        let ef = get_emergency_fund_status(conn)?;
        // Remaining KHR balance after 1.2M spend = 2.8M KHR = $700.00 USD; monthly essential = $200, target (3mo) = $600.
        assert_eq!(ef.monthly_essential_expense, "200.00");
        assert_eq!(ef.target_amount, "600.00");
        assert_eq!(ef.current_savings, "700.00");

        // Daily Allowance with positive + deficit flexible budget -> net deficit reduces flexible remaining (Defect #2).
        let now_d = Utc::now().date_naive();
        let m_start = format!("{}-{:02}-01", now_d.year(), now_d.month());
        create_budget(
            conn,
            CreateBudgetInput {
                name: "Dining Overspent".into(),
                category_id: dining.id,
                amount: "50.00".into(),
                currency: "USD".into(),
                period_type: Some("monthly".into()),
                display_period_kind: None,
                is_recurring: None,
                custom_period_id: None,
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: None,
                alert_at_percent: None,
                starts_on: Some(m_start),
                ends_on: None,
            },
        )?;
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: checking.id,
                amount: "80.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str,
                title: "Dinner Party".into(),
                category_id: None,
                splits: Some(vec![
                    xakufinance_lib::domain::transactions::SplitInput {
                        category_id: cats.iter().find(|c| c.name == "Dining").unwrap().id.clone(),
                        amount: "70.00".into(),
                        memo: None,
                    },
                    xakufinance_lib::domain::transactions::SplitInput {
                        category_id: groceries.id,
                        amount: "10.00".into(),
                        memo: None,
                    },
                ]),
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        let da = get_daily_allowance(conn, Some("USD"), Some("calendar_month"))?;
        assert_eq!(da.state, "over_budget");
        assert_eq!(da.flexible_remaining, "-20.00");
        Ok(())
    })
    .unwrap();
}

#[test]
fn reports_dashboard_insights_notifications_applock_and_reset() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acct = create_account(
            conn,
            CreateAccountInput {
                name: "Primary".into(),
                account_type: "checking".into(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-01-01".into()),
                opening_balance: Some("1000.00".into()),
                opening_balance_date: Some("2026-01-01".into()),
            },
        )?;
        let exp_cats = list_categories(conn, false, Some("expense"))?;
        let inc_cats = list_categories(conn, false, Some("income"))?;
        let dining = exp_cats.iter().find(|c| c.name == "Dining").unwrap();
        let salary = inc_cats.iter().find(|c| c.name == "Salary").unwrap();
        let today_str = Utc::now().date_naive().format("%Y-%m-%d").to_string();

        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "income".into(),
                account_id: acct.id.clone(),
                amount: "2500.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "Monthly Salary".into(),
                category_id: Some(salary.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id.clone(),
                amount: "120.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "Dinner".into(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: None,
                necessity: Some("lifestyle".into()),
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        let arch = create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".into(),
                account_id: acct.id,
                amount: "99.00".into(),
                currency: Some("USD".into()),
                occurred_on: today_str.clone(),
                title: "Archived Ghost".into(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".into()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        archive_transaction(conn, &arch.id, "mistake")?;

        // Distinct income vs expense reports & zero ledger drift (Defects #1 & #8).
        let inc_rep = get_income_report(conn, &ReportParams::default())?;
        let exp_rep = get_expense_report(conn, &ReportParams::default())?;
        let cf_rep = get_cash_flow_report(conn, &ReportParams::default())?;
        assert_eq!(inc_rep.report_type, "income");
        assert_eq!(exp_rep.report_type, "expense");
        assert_eq!(inc_rep.totals.get("total_income").unwrap(), "2500.00");
        assert_eq!(exp_rep.totals.get("total_expense").unwrap(), "120.00");
        assert_eq!(cf_rep.totals.get("net_cash_flow").unwrap(), "2380.00");
        assert_eq!(cf_rep.reconciliation.difference, "0.00");
        assert_eq!(cf_rep.reconciliation.expense_difference, "0.00");

        // Defect #16: Dashboard recent_transactions excludes archived transactions.
        let dash = get_dashboard(conn, &DashboardParams::default())?;
        assert!(dash
            .recent_transactions
            .items
            .iter()
            .all(|t| t.title != "Archived Ghost"));

        // Over-budget triggers budget notification & insight.
        create_budget(
            conn,
            CreateBudgetInput {
                name: "Tiny Dining".into(),
                category_id: dining.id.clone(),
                amount: "50.00".into(),
                currency: "USD".into(),
                period_type: Some("monthly".into()),
                display_period_kind: None,
                is_recurring: None,
                custom_period_id: None,
                rollover_enabled: Some(false),
                rollover_cap: None,
                is_flexible: Some(true),
                warn_at_percent: None,
                alert_at_percent: None,
                starts_on: Some(format!(
                    "{}-{:02}-01",
                    Utc::now().year(),
                    Utc::now().month()
                )),
                ends_on: None,
            },
        )?;
        let insights = get_insights(conn)?;
        assert!(insights.iter().any(|i| i.category == "budget"));

        // Configure quiet hours 00:00..23:59 on budget to verify suppression of desktop push candidate.
        update_notification_preferences(
            conn,
            vec![UpdateNotificationPreferenceInput {
                category: "budget".into(),
                in_app: Some(true),
                desktop_push: Some(true),
                email: None,
                threshold_percent: None,
                quiet_hours_start: Some(Some("00:00".into())),
                quiet_hours_end: Some(Some("23:59".into())),
                digest: None,
            }],
        )?;
        let eval = evaluate_notifications(conn)?;
        assert_eq!(eval.created_count, 1);
        assert_eq!(eval.desktop_push_candidates.len(), 0);
        let notifs = list_notifications(conn, &ListNotificationsParams::default())?;
        assert_eq!(notifs.len(), 1);

        let summary = get_workspace_summary(conn)?;
        // 1 opening balance + 1 income + 1 expense (archived tx excluded)
        assert_eq!(summary.transactions_count, 3);

        // AppLock Argon2id set / lock / unlock / disable cycle.
        let app_lock = AppLockState::load(&db).unwrap();
        let s1 = set_app_lock(
            conn,
            &app_lock,
            SetAppLockInput {
                secret: "135790".into(),
                mode: Some("pin".into()),
                auto_lock_minutes: Some(10),
                current_secret: None,
            },
        )?;
        assert!(s1.enabled);
        let s_locked = lock_app_now(conn, &app_lock)?;
        assert!(s_locked.locked);
        assert!(unlock_app(conn, &app_lock, "000000").is_err());
        let s_unlocked = unlock_app(conn, &app_lock, "135790")?;
        assert!(!s_unlocked.locked);
        let s_disabled = disable_app_lock(conn, &app_lock, Some("135790"))?;
        assert!(!s_disabled.enabled);

        // Defect #19: reset_local_data clears all tables cleanly despite delete immutability triggers.
        let reset = reset_local_data(conn, "RESET")?;
        assert!(reset.reset);
        assert!(reset.cleared_tables >= 30);
        Ok(())
    })
    .unwrap();
}
