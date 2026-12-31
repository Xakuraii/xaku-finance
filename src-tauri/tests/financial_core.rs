use chrono::NaiveDate;
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::database::migrations;
use xakufinance_lib::domain::accounts::{
    archive_account, create_account, get_account, list_accounts, set_opening_balance,
    ArchiveAccountInput, CreateAccountInput, SetOpeningBalanceInput,
};
use xakufinance_lib::domain::categories::CreateCategoryInput;
use xakufinance_lib::domain::categories::{archive_category, create_category, list_categories};
use xakufinance_lib::domain::currency::{
    upsert_currency, upsert_exchange_rate, UpsertCurrencyInput, UpsertExchangeRateInput,
};
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::tags::get_tag_analytics;
use xakufinance_lib::domain::transactions::{
    archive_transaction, create_transaction, get_transaction_audit, list_transactions,
    restore_transaction, update_transaction, CreateTransactionInput, SplitInput,
    TransactionFilters, UpdateTransactionInput,
};
use xakufinance_lib::domain::transfers::{archive_transfer, create_transfer, CreateTransferInput};
use xakufinance_lib::security::keystore::KeyStore;

fn setup_db() -> (TempDir, DatabaseManager) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        "Test Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "Asia/Phnom_Penh".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init ws");
    (temp, db)
}

#[test]
fn migrations_are_idempotent_and_immutability_triggers_block_tampering() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let ver = migrations::run_migrations(conn)?;
        assert_eq!(ver, 5);

        let acc = create_account(
            conn,
            CreateAccountInput {
                name: "ABA Checking".to_string(),
                account_type: "checking".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("100.00".to_string()),
                opening_balance_date: None,
            },
        )?;

        let je_id: String = conn.query_row(
            "SELECT id FROM journal_entry WHERE status = 'posted' LIMIT 1;",
            [],
            |r| r.get(0),
        )?;

        // Attempt direct SQL mutation on posted journal entry, posting, and audit log.
        assert!(
            conn.execute("DELETE FROM journal_entry WHERE id = ?1;", [&je_id])
                .is_err(),
            "trigger must reject DELETE on posted journal_entry"
        );
        assert!(
            conn.execute(
                "UPDATE journal_entry SET effective_date = '2020-01-01' WHERE id = ?1;",
                [&je_id]
            )
            .is_err(),
            "trigger must reject mutating effective_date on posted journal_entry"
        );
        assert!(
            conn.execute("UPDATE posting SET amount_minor = 999999;", [])
                .is_err(),
            "trigger must reject UPDATE on posting"
        );
        assert!(
            conn.execute("DELETE FROM posting;", []).is_err(),
            "trigger must reject DELETE on posting"
        );
        assert!(
            conn.execute("UPDATE txn_transaction_audit SET reason = 'tampered';", [])
                .is_err(),
            "trigger must reject UPDATE on txn_transaction_audit"
        );
        assert!(
            conn.execute("DELETE FROM txn_transaction_audit;", [])
                .is_err(),
            "trigger must reject DELETE on txn_transaction_audit"
        );

        assert_eq!(acc.balance_minor, 10000);
        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn liability_opening_balance_credits_liability_and_rejects_duplicate() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let card = create_account(
            conn,
            CreateAccountInput {
                name: "Visa Platinum".to_string(),
                account_type: "credit_card".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None, // defaults to liability
                description: None,
                is_spendable: Some(false),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("250.00".to_string()),
                opening_balance_date: None,
            },
        )?;
        assert_eq!(card.nature, "liability");
        // Credit-normal liability balance owed $250.00 => -25000 minor units in ledger!
        assert_eq!(card.balance_minor, -25000);

        // Duplicate opening balance must fail.
        assert!(set_opening_balance(
            conn,
            &card.id,
            SetOpeningBalanceInput {
                amount: "50.00".to_string(),
                as_of: "2026-12-02".to_string(),
            }
        )
        .is_err());

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn transaction_status_splits_optimistic_lock_and_audit_work_end_to_end() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acc = create_account(
            conn,
            CreateAccountInput {
                name: "Primary Cash".to_string(),
                account_type: "cash".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("1000.00".to_string()),
                opening_balance_date: None,
            },
        )?;

        let exp_cats = list_categories(conn, false, Some("expense"))?;
        let groceries = exp_cats.iter().find(|c| c.name == "Groceries").unwrap();
        let dining = exp_cats.iter().find(|c| c.name == "Dining").unwrap();

        // Pending transaction must NOT affect account balance.
        let pending_tx = create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: acc.id.clone(),
                amount: "120.00".to_string(),
                currency: None,
                occurred_on: "2026-12-02".to_string(),
                title: "Pending Hotel Booking".to_string(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: Some(vec!["travel".to_string()]),
                necessity: Some("lifestyle".to_string()),
                status: Some("pending".to_string()),
                description: None,
                notes: None,
                merchant: Some("Hotel".to_string()),
            },
        )?;
        assert_eq!(get_account(conn, &acc.id)?.balance_minor, 100_000);
        assert!(pending_tx.current_journal_entry_id.is_none());

        // Transition pending -> completed updates balance.
        let completed_tx = update_transaction(
            conn,
            &pending_tx.id,
            UpdateTransactionInput {
                expected_version: 1,
                reason: "Booking cleared".to_string(),
                amount: None,
                occurred_on: None,
                title: None,
                description: None,
                notes: None,
                merchant: None,
                category_id: None,
                splits: None,
                tags: Some(vec!["travel".to_string(), "cleared".to_string()]),
                necessity: None,
                status: Some("completed".to_string()),
            },
        )?;
        assert_eq!(completed_tx.version, 2);
        assert_eq!(completed_tx.tags, vec!["cleared", "travel"]);
        assert_eq!(get_account(conn, &acc.id)?.balance_minor, 88_000);

        // Stale expected_version must conflict.
        assert!(update_transaction(
            conn,
            &pending_tx.id,
            UpdateTransactionInput {
                expected_version: 1,
                reason: "Stale edit".to_string(),
                amount: Some("100.00".to_string()),
                occurred_on: None,
                title: None,
                description: None,
                notes: None,
                merchant: None,
                category_id: None,
                splits: None,
                tags: None,
                necessity: None,
                status: None,
            },
        )
        .is_err());

        // Split validation rejects mismatched sum, accepts exact sum.
        assert!(create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: acc.id.clone(),
                amount: "50.00".to_string(),
                currency: None,
                occurred_on: "2026-12-03".to_string(),
                title: "Bad Split".to_string(),
                category_id: None,
                splits: Some(vec![
                    SplitInput {
                        category_id: groceries.id.clone(),
                        amount: "30.00".to_string(),
                        memo: None,
                    },
                    SplitInput {
                        category_id: dining.id.clone(),
                        amount: "19.00".to_string(),
                        memo: None,
                    },
                ]),
                tags: None,
                necessity: None,
                status: Some("completed".to_string()),
                description: None,
                notes: None,
                merchant: None,
            },
        )
        .is_err());

        let split_tx = create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: acc.id.clone(),
                amount: "50.00".to_string(),
                currency: None,
                occurred_on: "2026-12-03".to_string(),
                title: "Supermarket Run".to_string(),
                category_id: None,
                splits: Some(vec![
                    SplitInput {
                        category_id: groceries.id.clone(),
                        amount: "35.00".to_string(),
                        memo: Some("Produce".to_string()),
                    },
                    SplitInput {
                        category_id: dining.id.clone(),
                        amount: "15.00".to_string(),
                        memo: Some("Cafe".to_string()),
                    },
                ]),
                tags: Some(vec!["weekly".to_string()]),
                necessity: Some("essential".to_string()),
                status: Some("completed".to_string()),
                description: None,
                notes: None,
                merchant: Some("Lucky Market".to_string()),
            },
        )?;
        assert_eq!(get_account(conn, &acc.id)?.balance_minor, 83_000);

        // Archive reverses entry, restore reposts entry.
        archive_transaction(conn, &split_tx.id, "Duplicate check")?;
        assert_eq!(get_account(conn, &acc.id)?.balance_minor, 88_000);
        restore_transaction(conn, &split_tx.id, Some("Confirmed valid"))?;
        assert_eq!(get_account(conn, &acc.id)?.balance_minor, 83_000);

        // Audit history recorded 3 revisions on split_tx.
        let audits = get_transaction_audit(conn, &split_tx.id)?;
        assert_eq!(audits.len(), 3);

        // Keyset pagination & search filtering work cleanly.
        let page1 = list_transactions(
            conn,
            &TransactionFilters {
                limit: Some(1),
                ..Default::default()
            },
        )?;
        assert_eq!(page1.results.len(), 1);
        assert!(page1.has_more);
        let page2 = list_transactions(
            conn,
            &TransactionFilters {
                cursor: page1.next_cursor,
                limit: Some(5),
                ..Default::default()
            },
        )?;
        assert_eq!(page2.results.len(), 2); // remaining tx + opening balance

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn category_archival_reassignment_reconciles_ledger_postings() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let acc = create_account(
            conn,
            CreateAccountInput {
                name: "Checking".to_string(),
                account_type: "checking".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("500.00".to_string()),
                opening_balance_date: None,
            },
        )?;
        let old_cat = create_category(
            conn,
            CreateCategoryInput {
                name: "Coffee Shops".to_string(),
                kind: "expense".to_string(),
                parent_id: None,
                icon: None,
                color: None,
                sort_order: None,
            },
        )?;
        let target_cat = create_category(
            conn,
            CreateCategoryInput {
                name: "Cafe & Snacks".to_string(),
                kind: "expense".to_string(),
                parent_id: None,
                icon: None,
                color: None,
                sort_order: None,
            },
        )?;

        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: acc.id.clone(),
                amount: "12.50".to_string(),
                currency: None,
                occurred_on: "2026-12-02".to_string(),
                title: "Latte".to_string(),
                category_id: Some(old_cat.id.clone()),
                splits: None,
                tags: None,
                necessity: None,
                status: Some("completed".to_string()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        let archived = archive_category(conn, &old_cat.id, Some(&target_cat.id))?;
        assert!(archived.is_archived);

        let old_la_bal: i64 = conn.query_row(
            "SELECT COALESCE(SUM(p.amount_minor), 0)
             FROM posting p
             JOIN ledger_account la ON la.id = p.ledger_account_id
             WHERE la.code = ?1;",
            [format!("expense:{}:USD", old_cat.id)],
            |r| r.get(0),
        )?;
        let target_la_bal: i64 = conn.query_row(
            "SELECT COALESCE(SUM(p.amount_minor), 0)
             FROM posting p
             JOIN ledger_account la ON la.id = p.ledger_account_id
             WHERE la.code = ?1;",
            [format!("expense:{}:USD", target_cat.id)],
            |r| r.get(0),
        )?;
        assert_eq!(old_la_bal, 0);
        assert_eq!(target_la_bal, 1250);

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn cross_currency_transfer_and_archive_reconcile_and_enforce_funds() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        let usd_acc = create_account(
            conn,
            CreateAccountInput {
                name: "ABA USD".to_string(),
                account_type: "checking".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("200.00".to_string()),
                opening_balance_date: None,
            },
        )?;
        let khr_acc = create_account(
            conn,
            CreateAccountInput {
                name: "ABA KHR".to_string(),
                account_type: "checking".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "KHR".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("100000.00".to_string()),
                opening_balance_date: None,
            },
        )?;

        // Overdraft on allows_negative_balance = false must fail.
        assert!(create_transfer(
            conn,
            CreateTransferInput {
                source_account_id: usd_acc.id.clone(),
                destination_account_id: khr_acc.id.clone(),
                source_amount: "250.00".to_string(),
                destination_amount: Some("1025000.00".to_string()),
                rate: None,
                reference_rate: None,
                transfer_fee: None,
                transfer_fee_category_id: None,
                conversion_fee_category_id: None,
                occurred_on: "2026-12-03".to_string(),
                notes: None,
            },
        )
        .is_err());

        // Valid USD -> KHR transfer with transfer fee and FX spread.
        let xfer = create_transfer(
            conn,
            CreateTransferInput {
                source_account_id: usd_acc.id.clone(),
                destination_account_id: khr_acc.id.clone(),
                source_amount: "100.00".to_string(),
                destination_amount: Some("405000.00".to_string()),
                rate: None,
                reference_rate: Some("4100".to_string()),
                transfer_fee: Some("2.00".to_string()),
                transfer_fee_category_id: None,
                conversion_fee_category_id: None,
                occurred_on: "2026-12-03".to_string(),
                notes: Some("FX top-up".to_string()),
            },
        )?;
        assert_eq!(xfer.conversion_fee_minor, 500_000); // 5,000.00 KHR spread
        assert_eq!(get_account(conn, &usd_acc.id)?.balance_minor, 9_800); // $200 - $100 - $2 = $98
        assert_eq!(get_account(conn, &khr_acc.id)?.balance_minor, 50_500_000); // 100k + 405k = 505k

        // Generic edit on transfer transaction must be blocked (Defect #11).
        assert!(update_transaction(
            conn,
            &xfer.transaction_id,
            UpdateTransactionInput {
                expected_version: 1,
                reason: "Illegal edit".to_string(),
                amount: Some("50.00".to_string()),
                occurred_on: None,
                title: None,
                description: None,
                notes: None,
                merchant: None,
                category_id: None,
                splits: None,
                tags: None,
                necessity: None,
                status: None,
            },
        )
        .is_err());

        // Archiving by transfer_id reverses both legs cleanly (Defect #13).
        let archived = archive_transfer(conn, &xfer.id, "Entered wrong amount")?;
        assert!(archived.is_archived);
        assert_eq!(get_account(conn, &usd_acc.id)?.balance_minor, 20_000);
        assert_eq!(get_account(conn, &khr_acc.id)?.balance_minor, 10_000_000);

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}

#[test]
fn multi_currency_tag_analytics_and_custom_currency_work_without_raw_mixing() {
    let (_tmp, db) = setup_db();

    db.with_writer(|conn| {
        // Add JPY (0 minor units) and an FX rate USD -> KHR = 4100.
        let jpy = upsert_currency(
            conn,
            UpsertCurrencyInput {
                code: "JPY".to_string(),
                name: "Japanese Yen".to_string(),
                symbol: "¥".to_string(),
                minor_unit: 0,
                is_active: Some(true),
            },
        )?;
        assert_eq!(jpy.minor_unit, 0);

        upsert_exchange_rate(
            conn,
            UpsertExchangeRateInput {
                base_currency: "USD".to_string(),
                quote_currency: "KHR".to_string(),
                rate: "4100".to_string(),
                effective_date: "2026-12-01".to_string(),
                source: Some("manual".to_string()),
            },
        )?;

        let usd_acc = create_account(
            conn,
            CreateAccountInput {
                name: "USD Wallet".to_string(),
                account_type: "cash".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("100.00".to_string()),
                opening_balance_date: None,
            },
        )?;
        let jpy_acc = create_account(
            conn,
            CreateAccountInput {
                name: "JPY Travel Cash".to_string(),
                account_type: "cash".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "JPY".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: Some("2026-12-01".to_string()),
                opening_balance: Some("10000".to_string()),
                opening_balance_date: None,
            },
        )?;

        let dining = list_categories(conn, false, Some("expense"))?
            .into_iter()
            .find(|c| c.name == "Dining")
            .unwrap();

        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: usd_acc.id.clone(),
                amount: "10.00".to_string(),
                currency: None,
                occurred_on: "2026-12-02".to_string(),
                title: "Phnom Penh Lunch".to_string(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: Some(vec!["food".to_string()]),
                necessity: Some("essential".to_string()),
                status: Some("completed".to_string()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;
        // JPY expense has NO FX rate to KHR — must NOT silently mix 1:1!
        create_transaction(
            conn,
            CreateTransactionInput {
                transaction_type: "expense".to_string(),
                account_id: jpy_acc.id.clone(),
                amount: "1500".to_string(),
                currency: None,
                occurred_on: "2026-12-02".to_string(),
                title: "Tokyo Ramen".to_string(),
                category_id: Some(dining.id.clone()),
                splits: None,
                tags: Some(vec!["food".to_string()]),
                necessity: Some("essential".to_string()),
                status: Some("completed".to_string()),
                description: None,
                notes: None,
                merchant: None,
            },
        )?;

        let analytics = get_tag_analytics(
            conn,
            Some(NaiveDate::from_ymd_opt(2026, 12, 1).unwrap()),
            Some(NaiveDate::from_ymd_opt(2026, 12, 31).unwrap()),
            Some("KHR"),
        )?;
        assert_eq!(analytics.currency, "KHR");
        // $10.00 * 4100 = 41,000.00 KHR (4,100,000 minor units). JPY excluded & flagged!
        assert_eq!(analytics.total_expense_minor, 4_100_000);
        assert!(analytics.conversion_unavailable);
        assert_eq!(analytics.unconverted_currencies, vec!["JPY".to_string()]);

        // Batched list_accounts returns all accounts with exact balances.
        let accounts = list_accounts(conn, false)?;
        assert_eq!(accounts.len(), 2);
        let jpy_after = get_account(conn, &jpy_acc.id)?;
        assert_eq!(jpy_after.balance_minor, 8500);
        assert_eq!(jpy_after.balance, "8500");

        // Archiving account with non-zero balance requires acknowledgement.
        assert!(archive_account(
            conn,
            &jpy_acc.id,
            ArchiveAccountInput {
                reason: Some("Close trip wallet".to_string()),
                acknowledge_balance: Some(false),
            },
        )
        .is_err());

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced, "drift: {:?}", recon.drift_details);
        Ok(())
    })
    .unwrap();
}
