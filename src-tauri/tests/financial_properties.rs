use proptest::prelude::*;
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, get_account, CreateAccountInput};
use xakufinance_lib::domain::categories::list_categories;
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::money::{format_money, parse_money};
use xakufinance_lib::domain::transactions::{
    archive_transaction, create_transaction, restore_transaction, CreateTransactionInput,
    SplitInput,
};
use xakufinance_lib::domain::transfers::{create_transfer, CreateTransferInput};
use xakufinance_lib::security::keystore::KeyStore;

#[derive(Debug, Clone)]
enum Op {
    Income(i64),
    Expense(i64),
    SplitExpense(i64, i64),
    PendingExpense(i64),
    CancelledIncome(i64),
    TransferAtoB(i64, i64),
    ArchiveLatest,
    RestoreLatest,
}

fn op_strategy() -> impl Strategy<Value = Op> {
    prop_oneof![
        (100_i64..=50_000_i64).prop_map(Op::Income),
        (100_i64..=20_000_i64).prop_map(Op::Expense),
        (100_i64..=10_000_i64, 100_i64..=10_000_i64).prop_map(|(a, b)| Op::SplitExpense(a, b)),
        (100_i64..=25_000_i64).prop_map(Op::PendingExpense),
        (100_i64..=25_000_i64).prop_map(Op::CancelledIncome),
        (100_i64..=15_000_i64, 0_i64..=500_i64).prop_map(|(amt, fee)| Op::TransferAtoB(amt, fee)),
        Just(Op::ArchiveLatest),
        Just(Op::RestoreLatest),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(32))]

    #[test]
    fn money_parse_format_roundtrips_for_all_valid_minor_units(
        amount in -1_000_000_000_i64..=1_000_000_000_i64,
        minor_unit in 0_u8..=4_u8
    ) {
        let formatted = format_money(amount, minor_unit);
        let parsed = parse_money(&formatted, "TST", minor_unit).expect("valid formatted money");
        prop_assert_eq!(parsed.amount_minor, amount);
        prop_assert_eq!(parsed.format(), formatted);
    }

    #[test]
    fn randomized_financial_operations_preserve_ledger_invariants(
        ops in prop::collection::vec(op_strategy(), 1..=25)
    ) {
        let temp = TempDir::new().unwrap();
        let paths = AppPaths::from_root(temp.path().to_path_buf()).unwrap();
        let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
        let db = DatabaseManager::open(paths, &ks).unwrap();
        db.initialize_workspace(
            "PropTest".into(),
            "USD".into(),
            "en-US".into(),
            "UTC".into(),
            "dark".into(),
            1,
        ).unwrap();

        db.with_writer(|conn| {
            let acc_a = create_account(conn, CreateAccountInput {
                name: "Account A".into(),
                account_type: "checking".into(),
            storage_group: None,
            custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-12-01".into()),
                opening_balance: Some("10000.00".into()),
                opening_balance_date: None,
            })?;
            let acc_b = create_account(conn, CreateAccountInput {
                name: "Account B".into(),
                account_type: "checking".into(),
            storage_group: None,
            custom_group_label: None,
                currency: "USD".into(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(true),
                display_order: None,
                opened_on: Some("2026-12-01".into()),
                opening_balance: Some("5000.00".into()),
                opening_balance_date: None,
            })?;

            let inc_cat = list_categories(conn, false, Some("income"))?.into_iter().next().unwrap();
            let exp_cats = list_categories(conn, false, Some("expense"))?;
            let exp1 = &exp_cats[0];
            let exp2 = &exp_cats[1];

            let mut expected_total_assets: i64 = 1_500_000;
            let mut active_tx_ids: Vec<(String, i64)> = Vec::new(); // (id, signed_delta_on_A)
            let mut archived_tx_ids: Vec<(String, i64)> = Vec::new();

            for (idx, op) in ops.iter().enumerate() {
                match *op {
                    Op::Income(amt) => {
                        let tx = create_transaction(conn, CreateTransactionInput {
                            transaction_type: "income".into(),
                            account_id: acc_a.id.clone(),
                            amount: format_money(amt, 2),
                            currency: None,
                            occurred_on: "2026-12-05".into(),
                            title: format!("Inc {idx}"),
                            category_id: Some(inc_cat.id.clone()),
                            splits: None,
                            tags: None,
                            necessity: None,
                            status: Some("completed".into()),
                            description: None,
                            notes: None,
                            merchant: None,
                        })?;
                        expected_total_assets += amt;
                        active_tx_ids.push((tx.id, amt));
                    }
                    Op::Expense(amt) => {
                        let tx = create_transaction(conn, CreateTransactionInput {
                            transaction_type: "expense".into(),
                            account_id: acc_a.id.clone(),
                            amount: format_money(amt, 2),
                            currency: None,
                            occurred_on: "2026-12-05".into(),
                            title: format!("Exp {idx}"),
                            category_id: Some(exp1.id.clone()),
                            splits: None,
                            tags: None,
                            necessity: None,
                            status: Some("completed".into()),
                            description: None,
                            notes: None,
                            merchant: None,
                        })?;
                        expected_total_assets -= amt;
                        active_tx_ids.push((tx.id, -amt));
                    }
                    Op::SplitExpense(a, b) => {
                        let total = a + b;
                        let tx = create_transaction(conn, CreateTransactionInput {
                            transaction_type: "expense".into(),
                            account_id: acc_a.id.clone(),
                            amount: format_money(total, 2),
                            currency: None,
                            occurred_on: "2026-12-05".into(),
                            title: format!("Split {idx}"),
                            category_id: None,
                            splits: Some(vec![
                                SplitInput { category_id: exp1.id.clone(), amount: format_money(a, 2), memo: None },
                                SplitInput { category_id: exp2.id.clone(), amount: format_money(b, 2), memo: None },
                            ]),
                            tags: None,
                            necessity: None,
                            status: Some("completed".into()),
                            description: None,
                            notes: None,
                            merchant: None,
                        })?;
                        assert_eq!(tx.splits.iter().map(|s| s.amount_minor).sum::<i64>(), total);
                        expected_total_assets -= total;
                        active_tx_ids.push((tx.id, -total));
                    }
                    Op::PendingExpense(amt) => {
                        create_transaction(conn, CreateTransactionInput {
                            transaction_type: "expense".into(),
                            account_id: acc_a.id.clone(),
                            amount: format_money(amt, 2),
                            currency: None,
                            occurred_on: "2026-12-05".into(),
                            title: format!("Pending {idx}"),
                            category_id: Some(exp1.id.clone()),
                            splits: None,
                            tags: None,
                            necessity: None,
                            status: Some("pending".into()),
                            description: None,
                            notes: None,
                            merchant: None,
                        })?;
                        // Pending must NOT change total assets.
                    }
                    Op::CancelledIncome(amt) => {
                        create_transaction(conn, CreateTransactionInput {
                            transaction_type: "income".into(),
                            account_id: acc_a.id.clone(),
                            amount: format_money(amt, 2),
                            currency: None,
                            occurred_on: "2026-12-05".into(),
                            title: format!("Cancelled {idx}"),
                            category_id: Some(inc_cat.id.clone()),
                            splits: None,
                            tags: None,
                            necessity: None,
                            status: Some("cancelled".into()),
                            description: None,
                            notes: None,
                            merchant: None,
                        })?;
                        // Cancelled must NOT change total assets.
                    }
                    Op::TransferAtoB(amt, fee) => {
                        create_transfer(conn, CreateTransferInput {
                            source_account_id: acc_a.id.clone(),
                            destination_account_id: acc_b.id.clone(),
                            source_amount: format_money(amt, 2),
                            destination_amount: None,
                            rate: None,
                            reference_rate: None,
                            transfer_fee: if fee > 0 { Some(format_money(fee, 2)) } else { None },
                            transfer_fee_category_id: None,
                            conversion_fee_category_id: None,
                            occurred_on: "2026-12-05".into(),
                            notes: None,
                        })?;
                        // Same-currency transfer leaves combined assets unchanged except for fee!
                        expected_total_assets -= fee;
                    }
                    Op::ArchiveLatest => {
                        if let Some((tx_id, delta)) = active_tx_ids.pop() {
                            archive_transaction(conn, &tx_id, "proptest archive")?;
                            expected_total_assets -= delta;
                            archived_tx_ids.push((tx_id, delta));
                        }
                    }
                    Op::RestoreLatest => {
                        if let Some((tx_id, delta)) = archived_tx_ids.pop() {
                            restore_transaction(conn, &tx_id, Some("proptest restore"))?;
                            expected_total_assets += delta;
                            active_tx_ids.push((tx_id, delta));
                        }
                    }
                }
            }

            let bal_a = get_account(conn, &acc_a.id)?.balance_minor;
            let bal_b = get_account(conn, &acc_b.id)?.balance_minor;
            assert_eq!(bal_a + bal_b, expected_total_assets);

            let recon = reconcile_ledger(conn)?;
            assert!(recon.balanced, "drift: {:?}", recon.drift_details);
            Ok(())
        }).unwrap();
    }
}
