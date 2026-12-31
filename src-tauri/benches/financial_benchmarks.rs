use chrono::{NaiveDate, Utc};
use criterion::{black_box, criterion_group, criterion_main, Criterion};
use rusqlite::{params, Connection};
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, list_accounts, CreateAccountInput};
use xakufinance_lib::domain::categories::list_categories;
use xakufinance_lib::domain::currency::{upsert_exchange_rate, UpsertExchangeRateInput};
use xakufinance_lib::domain::dashboard::{get_dashboard, DashboardParams};
use xakufinance_lib::domain::ledger::get_or_create_category_ledger_account;
use xakufinance_lib::domain::money::{
    convert_money, format_money, parse_exchange_rate, parse_money,
};
use xakufinance_lib::domain::reports::{get_cash_flow_report, ReportParams};
use xakufinance_lib::domain::transactions::{list_transactions, TransactionFilters};
use xakufinance_lib::security::keystore::KeyStore;

fn seed_dataset(conn: &mut Connection, count: usize) {
    let acc_usd = create_account(
        conn,
        CreateAccountInput {
            name: "Bench USD Checking".to_string(),
            account_type: "checking".to_string(),
            storage_group: None,
            custom_group_label: None,
            currency: "USD".to_string(),
            nature: None,
            description: None,
            is_spendable: Some(true),
            allows_negative_balance: Some(false),
            display_order: Some(1),
            opened_on: Some("2025-12-01".to_string()),
            opening_balance: Some("250000.00".to_string()),
            opening_balance_date: Some("2025-12-01".to_string()),
        },
    )
    .expect("create usd account");

    upsert_exchange_rate(
        conn,
        UpsertExchangeRateInput {
            base_currency: "USD".to_string(),
            quote_currency: "KHR".to_string(),
            rate: "4100.0000000000".to_string(),
            effective_date: "2026-01-01".to_string(),
            source: Some("manual".to_string()),
        },
    )
    .expect("rate");

    let exp_cat = list_categories(conn, false, Some("expense"))
        .expect("cats")
        .into_iter()
        .next()
        .expect("exp cat");
    let inc_cat = list_categories(conn, false, Some("income"))
        .expect("cats")
        .into_iter()
        .next()
        .expect("inc cat");

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction().expect("tx");
    let acc_la_id: String = tx
        .query_row(
            "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
            params![acc_usd.id],
            |r| r.get(0),
        )
        .expect("acc la");
    let exp_la_id =
        get_or_create_category_ledger_account(&tx, &exp_cat.id, "expense", &exp_cat.name, "USD")
            .expect("exp la");
    let inc_la_id =
        get_or_create_category_ledger_account(&tx, &inc_cat.id, "income", &inc_cat.name, "USD")
            .expect("inc la");

    let mut base_seq: i64 = tx
        .query_row("SELECT ledger_seq FROM workspace LIMIT 1;", [], |r| {
            r.get(0)
        })
        .expect("seq");

    let base_date = NaiveDate::from_ymd_opt(2026, 1, 1).expect("date");
    {
        let mut ins_je = tx
            .prepare_cached(
                "INSERT INTO journal_entry
                    (id, entry_type, status, effective_date, posted_at, source_type, source_id,
                     description, fx_snapshot, reverses_entry_id, reversed_by_entry_id, ledger_seq,
                     created_at, updated_at)
                 VALUES (?1, ?2, 'posted', ?3, ?4, 'transaction', ?5, ?6, '{}', NULL, NULL, ?7, ?4, ?4);",
            )
            .expect("prep je");
        let mut ins_post = tx
            .prepare_cached(
                "INSERT INTO posting
                    (journal_entry_id, ledger_account_id, currency_code, amount_minor, memo, created_at)
                 VALUES (?1, ?2, 'USD', ?3, NULL, ?4);",
            )
            .expect("prep post");
        let mut ins_tx = tx
            .prepare_cached(
                "INSERT INTO txn_transaction
                    (id, account_id, currency_code, transaction_type, status, amount_minor, occurred_on,
                     title, description, notes, merchant, category_id, necessity, is_split, version,
                     current_journal_entry_id, counterparty_transaction_id, is_archived, archived_at,
                     created_at, updated_at)
                 VALUES (?1, ?2, 'USD', ?3, 'completed', ?4, ?5, ?6, NULL, NULL, 'Bench Merchant',
                         ?7, 'essential', 0, 1, ?8, NULL, 0, NULL, ?9, ?9);",
            )
            .expect("prep tx");

        for i in 1..=count {
            base_seq += 1;
            let is_income = i % 10 == 0;
            let tx_type = if is_income { "income" } else { "expense" };
            let (cat_id, cat_la) = if is_income {
                (&inc_cat.id, &inc_la_id)
            } else {
                (&exp_cat.id, &exp_la_id)
            };
            let amount_minor: i64 = if is_income {
                25_000 + ((i % 7) as i64 * 1_000)
            } else {
                1_200 + ((i % 50) as i64 * 150)
            };
            let acc_posting = if is_income {
                amount_minor
            } else {
                -amount_minor
            };
            let cat_posting = -acc_posting;
            let day_offset = (i % 340) as i64;
            let date_str = (base_date + chrono::Duration::days(day_offset))
                .format("%Y-%m-%d")
                .to_string();
            let je_id = format!("00000000-0000-4000-9000-{i:012x}");
            let tx_id = format!("00000000-0000-4000-8000-{i:012x}");
            let title = format!("Bench Tx #{i}");

            ins_je
                .execute(params![
                    je_id, tx_type, date_str, now, tx_id, title, base_seq
                ])
                .expect("ins je");
            ins_post
                .execute(params![je_id, acc_la_id, acc_posting, now])
                .expect("ins post 1");
            ins_post
                .execute(params![je_id, cat_la, cat_posting, now])
                .expect("ins post 2");
            ins_tx
                .execute(params![
                    tx_id,
                    acc_usd.id,
                    tx_type,
                    amount_minor,
                    date_str,
                    title,
                    cat_id,
                    je_id,
                    now
                ])
                .expect("ins tx");
        }
    }

    tx.execute("UPDATE workspace SET ledger_seq = ?1;", params![base_seq])
        .expect("update seq");
    tx.commit().expect("commit");
}

fn bench_money_ops(c: &mut Criterion) {
    let rate = parse_exchange_rate("4100.0000000000").expect("rate");
    c.bench_function("money_parse_format_convert", |b| {
        b.iter(|| {
            let m = parse_money(black_box("1245.67"), "USD", 2).expect("parse");
            let converted = convert_money(black_box(m.amount_minor), 2, rate, 2).expect("conv");
            black_box(format_money(converted, 2))
        })
    });
}

fn bench_queries_10k(c: &mut Criterion) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        "Criterion 10k".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init");
    db.with_writer(|conn| {
        seed_dataset(conn, 10_000);
        Ok(())
    })
    .expect("seed 10k");

    let filters = TransactionFilters {
        limit: Some(50),
        ..Default::default()
    };
    let report_params = ReportParams {
        start: Some("2026-01-01".to_string()),
        end: Some("2026-12-31".to_string()),
        currency: Some("USD".to_string()),
        ..Default::default()
    };
    let dash_params = DashboardParams {
        start: Some("2026-01-01".to_string()),
        end: Some("2026-12-31".to_string()),
        ..Default::default()
    };

    c.bench_function("db_list_accounts_10k", |b| {
        b.iter(|| {
            db.with_reader(|conn| list_accounts(conn, false))
                .expect("list_accounts")
        })
    });

    c.bench_function("db_list_transactions_keyset_10k", |b| {
        b.iter(|| {
            db.with_reader(|conn| list_transactions(conn, &filters))
                .expect("list_transactions")
        })
    });

    c.bench_function("db_get_cash_flow_report_10k", |b| {
        b.iter(|| {
            db.with_reader(|conn| get_cash_flow_report(conn, &report_params))
                .expect("cash_flow")
        })
    });

    c.bench_function("db_get_dashboard_10k", |b| {
        b.iter(|| {
            db.with_writer(|conn| get_dashboard(conn, &dash_params))
                .expect("dashboard")
        })
    });
}

criterion_group!(benches, bench_money_ops, bench_queries_10k);
criterion_main!(benches);
