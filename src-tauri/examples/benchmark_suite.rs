use std::fs::File;
use std::io::Write;
use std::time::Instant;

use chrono::{Duration, NaiveDate, Utc};
use rusqlite::{params, Connection};
use tempfile::TempDir;

use xakufinance_lib::backup::service::{create_backup, verify_backup};
use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, list_accounts, CreateAccountInput};
use xakufinance_lib::domain::analytics::get_net_worth;
use xakufinance_lib::domain::categories::list_categories;
use xakufinance_lib::domain::currency::{upsert_exchange_rate, UpsertExchangeRateInput};
use xakufinance_lib::domain::dashboard::{get_dashboard, DashboardParams};
use xakufinance_lib::domain::imports::{
    commit_import_job, stage_import, ColumnMapping, StageImportInput,
};
use xakufinance_lib::domain::ledger::get_or_create_category_ledger_account;
use xakufinance_lib::domain::reports::{
    get_cash_flow_report, get_category_report, get_expense_report, get_income_report, ReportParams,
};
use xakufinance_lib::domain::transactions::{
    create_transaction, list_transactions, CreateTransactionInput, TransactionFilters,
};
use xakufinance_lib::security::keystore::KeyStore;

struct Stats {
    n: usize,
    min: f64,
    p50: f64,
    p95: f64,
    mean: f64,
    max: f64,
}

fn summarize(samples: &[f64]) -> Stats {
    let mut sorted = samples.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let n = sorted.len();
    let sum: f64 = sorted.iter().sum();
    let p50 = sorted[n / 2];
    let p95_idx = ((n as f64) * 0.95).ceil() as usize;
    let p95 = sorted[p95_idx.saturating_sub(1).min(n - 1)];
    Stats {
        n,
        min: sorted[0],
        p50,
        p95,
        mean: sum / (n as f64),
        max: sorted[n - 1],
    }
}

fn measure<F, T>(warmup: usize, iters: usize, mut f: F) -> Stats
where
    F: FnMut() -> T,
{
    for _ in 0..warmup {
        let _ = f();
    }
    let mut times = Vec::with_capacity(iters);
    for _ in 0..iters {
        let t0 = Instant::now();
        let _ = f();
        times.push(t0.elapsed().as_secs_f64() * 1000.0);
    }
    summarize(&times)
}

fn seed_batch(
    conn: &mut Connection,
    start_idx: usize,
    end_idx: usize,
    acc_usd: &str,
    acc_khr: &str,
    exp_cat_id: &str,
    inc_cat_id: &str,
) {
    let now = Utc::now().to_rfc3339();
    let base_date = NaiveDate::from_ymd_opt(2026, 1, 1).expect("date");

    let chunk_size = 50_000usize;
    let mut cur = start_idx;

    while cur <= end_idx {
        let chunk_end = (cur + chunk_size - 1).min(end_idx);
        let tx = conn.transaction().expect("begin seed tx");

        let usd_la: String = tx
            .query_row(
                "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
                params![acc_usd],
                |r| r.get(0),
            )
            .expect("usd la");
        let khr_la: String = tx
            .query_row(
                "SELECT id FROM ledger_account WHERE owner_type = 'account' AND owner_id = ?1;",
                params![acc_khr],
                |r| r.get(0),
            )
            .expect("khr la");
        let exp_usd_la =
            get_or_create_category_ledger_account(&tx, exp_cat_id, "expense", "Groceries", "USD")
                .expect("exp usd la");
        let inc_usd_la =
            get_or_create_category_ledger_account(&tx, inc_cat_id, "income", "Salary", "USD")
                .expect("inc usd la");
        let exp_khr_la =
            get_or_create_category_ledger_account(&tx, exp_cat_id, "expense", "Groceries", "KHR")
                .expect("exp khr la");
        let inc_khr_la =
            get_or_create_category_ledger_account(&tx, inc_cat_id, "income", "Salary", "KHR")
                .expect("inc khr la");

        let mut seq: i64 = tx
            .query_row("SELECT ledger_seq FROM workspace LIMIT 1;", [], |r| {
                r.get(0)
            })
            .expect("seq");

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
                     VALUES (?1, ?2, ?3, ?4, NULL, ?5);",
                )
                .expect("prep post");
            let mut ins_tx = tx
                .prepare_cached(
                    "INSERT INTO txn_transaction
                        (id, account_id, currency_code, transaction_type, status, amount_minor, occurred_on,
                         title, description, notes, merchant, category_id, necessity, is_split, version,
                         current_journal_entry_id, counterparty_transaction_id, is_archived, archived_at,
                         created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, 'completed', ?5, ?6, ?7, NULL, NULL, 'Market Bench',
                             ?8, 'essential', 0, 1, ?9, NULL, 0, NULL, ?10, ?10);",
                )
                .expect("prep tx");

            for i in cur..=chunk_end {
                seq += 1;
                let use_khr = i % 4 == 0;
                let is_income = i % 12 == 0;
                let tx_type = if is_income { "income" } else { "expense" };
                let currency = if use_khr { "KHR" } else { "USD" };
                let (acc_id, acc_la) = if use_khr {
                    (acc_khr, &khr_la)
                } else {
                    (acc_usd, &usd_la)
                };
                let (cat_id, cat_la) = match (use_khr, is_income) {
                    (false, false) => (exp_cat_id, &exp_usd_la),
                    (false, true) => (inc_cat_id, &inc_usd_la),
                    (true, false) => (exp_cat_id, &exp_khr_la),
                    (true, true) => (inc_cat_id, &inc_khr_la),
                };

                let amount_minor: i64 = if use_khr {
                    if is_income {
                        1_500_000 + ((i % 5) as i64 * 100_000)
                    } else {
                        50_000 + ((i % 40) as i64 * 5_000)
                    }
                } else if is_income {
                    30_000 + ((i % 5) as i64 * 2_000)
                } else {
                    1_000 + ((i % 40) as i64 * 125)
                };
                let acc_posting = if is_income {
                    amount_minor
                } else {
                    -amount_minor
                };
                let cat_posting = -acc_posting;
                let day_offset = (i % 340) as i64;
                let occurred_on = (base_date + Duration::days(day_offset))
                    .format("%Y-%m-%d")
                    .to_string();
                let je_id = format!("00000000-0000-4000-b000-{i:012x}");
                let tx_id = format!("00000000-0000-4000-a000-{i:012x}");
                let title = format!("Bench Transaction #{i}");

                ins_je
                    .execute(params![je_id, tx_type, occurred_on, now, tx_id, title, seq])
                    .expect("ins je");
                ins_post
                    .execute(params![je_id, acc_la, currency, acc_posting, now])
                    .expect("ins post 1");
                ins_post
                    .execute(params![je_id, cat_la, currency, cat_posting, now])
                    .expect("ins post 2");
                ins_tx
                    .execute(params![
                        tx_id,
                        acc_id,
                        currency,
                        tx_type,
                        amount_minor,
                        occurred_on,
                        title,
                        cat_id,
                        je_id,
                        now
                    ])
                    .expect("ins tx");
            }
        }

        tx.execute("UPDATE workspace SET ledger_seq = ?1;", params![seq])
            .expect("update seq");
        tx.commit().expect("commit seed chunk");
        cur = chunk_end + 1;
    }
}

fn run_tier_benchmarks(
    db: &DatabaseManager,
    label: &str,
    acc_usd: &str,
    exp_cat_id: &str,
    iters: usize,
) {
    let report_params = ReportParams {
        start: Some("2026-01-01".to_string()),
        end: Some("2026-12-31".to_string()),
        currency: Some("USD".to_string()),
        ..Default::default()
    };
    let dash_params = DashboardParams {
        start: Some("2026-01-01".to_string()),
        end: Some("2026-12-31".to_string()),
        currency: Some("USD".to_string()),
        ..Default::default()
    };
    let search_filters = TransactionFilters {
        q: Some("Bench Transaction #9".to_string()),
        limit: Some(50),
        ..Default::default()
    };

    let db_bytes = std::fs::metadata(&db.paths().db_path)
        .map(|m| m.len())
        .unwrap_or(0);

    println!(
        "\n### Tier: {label} (DB size: {:.2} MB)",
        (db_bytes as f64) / (1024.0 * 1024.0)
    );
    println!("| Operation | n | Min (ms) | p50 (ms) | p95 (ms) | Mean (ms) | Max (ms) |");
    println!("|---|---:|---:|---:|---:|---:|---:|");
    let _ = std::io::stdout().flush();

    let print_row = |name: &str, s: Stats| {
        println!(
            "| `{name}` | {} | {:.3} | {:.3} | {:.3} | {:.3} | {:.3} |",
            s.n, s.min, s.p50, s.p95, s.mean, s.max
        );
        let _ = std::io::stdout().flush();
    };

    let mut write_seq = 0usize;
    let create_stats = measure(2, iters, || {
        write_seq += 1;
        db.with_writer(|conn| {
            create_transaction(
                conn,
                CreateTransactionInput {
                    transaction_type: "expense".to_string(),
                    account_id: acc_usd.to_string(),
                    amount: "12.34".to_string(),
                    currency: None,
                    occurred_on: "2026-12-07".to_string(),
                    title: format!("Bench Live Write {write_seq}"),
                    category_id: Some(exp_cat_id.to_string()),
                    splits: None,
                    tags: None,
                    necessity: Some("essential".to_string()),
                    status: Some("completed".to_string()),
                    description: None,
                    notes: None,
                    merchant: Some("Bench Mart".to_string()),
                },
            )
        })
        .expect("create_tx")
    });
    print_row("create_transaction", create_stats);

    let accounts_stats = measure(2, iters, || {
        db.with_reader(|conn| list_accounts(conn, false))
            .expect("list_accounts")
    });
    print_row("list_accounts", accounts_stats);

    let dash_stats = measure(2, iters, || {
        db.with_writer(|conn| get_dashboard(conn, &dash_params))
            .expect("get_dashboard")
    });
    print_row("get_dashboard", dash_stats);

    let search_stats = measure(2, iters, || {
        db.with_reader(|conn| list_transactions(conn, &search_filters))
            .expect("list_transactions")
    });
    print_row("transaction_search_filter (50)", search_stats);

    let inc_stats = measure(1, iters, || {
        db.with_reader(|conn| get_income_report(conn, &report_params))
            .expect("income_report")
    });
    print_row("get_income_report (12-mo)", inc_stats);

    let exp_stats = measure(1, iters, || {
        db.with_reader(|conn| get_expense_report(conn, &report_params))
            .expect("expense_report")
    });
    print_row("get_expense_report (12-mo)", exp_stats);

    let cat_stats = measure(1, iters, || {
        db.with_reader(|conn| get_category_report(conn, &report_params))
            .expect("category_report")
    });
    print_row("get_category_report (12-mo)", cat_stats);

    let cf_stats = measure(1, iters, || {
        db.with_reader(|conn| get_cash_flow_report(conn, &report_params))
            .expect("cash_flow_report")
    });
    print_row("get_cash_flow_report (12-mo)", cf_stats);

    let nw_stats = measure(2, iters, || {
        db.with_writer(|conn| get_net_worth(conn, Some("USD"), Some("2026-12-07")))
            .expect("get_net_worth")
    });
    print_row("get_net_worth", nw_stats);
}

fn print_query_plans(conn: &Connection) {
    println!("\n### SQLite EXPLAIN QUERY PLAN Audit");
    let queries = [
        (
            "account_balances_fast",
            "EXPLAIN QUERY PLAN SELECT a.id, COALESCE((SELECT SUM(p.amount_minor) FROM posting p WHERE p.ledger_account_id = la.id), 0) FROM account a LEFT JOIN ledger_account la ON la.owner_type = 'account' AND la.owner_id = a.id WHERE a.is_archived = 0;",
        ),
        (
            "transactions_keyset",
            "EXPLAIN QUERY PLAN SELECT t.id FROM txn_transaction t WHERE t.is_archived = 0 ORDER BY t.occurred_on DESC, t.created_at DESC, t.id DESC LIMIT 51;",
        ),
        (
            "report_day_bucket",
            "EXPLAIN QUERY PLAN SELECT occurred_on, currency_code, SUM(amount_minor), COUNT(*) FROM txn_transaction WHERE is_archived = 0 AND status = 'completed' AND transaction_type = 'income' AND occurred_on >= '2026-01-01' AND occurred_on <= '2026-12-31' GROUP BY occurred_on, currency_code ORDER BY occurred_on ASC;",
        ),
        (
            "report_category_union",
            "EXPLAIN QUERY PLAN SELECT COALESCE(c.id, 'uncategorized'), COALESCE(c.name, 'Uncategorized'), t.currency_code, SUM(amt), COUNT(*) FROM (SELECT t.category_id, t.currency_code, t.amount_minor AS amt FROM txn_transaction t WHERE t.is_archived = 0 AND t.status = 'completed' AND t.transaction_type = 'income' AND t.is_split = 0 AND t.occurred_on >= '2026-01-01' AND t.occurred_on <= '2026-12-31' UNION ALL SELECT s.category_id, t.currency_code, s.amount_minor AS amt FROM txn_transaction_split s JOIN txn_transaction t ON t.id = s.transaction_id WHERE t.is_archived = 0 AND t.status = 'completed' AND t.transaction_type = 'income' AND t.is_split = 1 AND t.occurred_on >= '2026-01-01' AND t.occurred_on <= '2026-12-31') t LEFT JOIN category c ON c.id = t.category_id GROUP BY 1, 2, t.currency_code;",
        ),
        (
            "report_reconciliation_ledger",
            "EXPLAIN QUERY PLAN SELECT la.kind, p.currency_code, COALESCE(SUM(CASE WHEN la.kind = 'income' THEN -p.amount_minor ELSE p.amount_minor END), 0) FROM posting p JOIN journal_entry je ON je.id = p.journal_entry_id JOIN ledger_account la ON la.id = p.ledger_account_id WHERE la.kind IN ('income', 'expense') AND je.status IN ('posted', 'reversed') AND je.effective_date >= '2026-01-01' AND je.effective_date <= '2026-12-31' GROUP BY la.kind, p.currency_code;",
        ),
        (
            "cash_flow_monthly",
            "EXPLAIN QUERY PLAN SELECT occurred_on, transaction_type, currency_code, SUM(amount_minor) FROM txn_transaction WHERE is_archived = 0 AND status = 'completed' AND transaction_type IN ('income', 'expense') AND occurred_on >= '2026-01-01' AND occurred_on <= '2026-12-31' GROUP BY occurred_on, transaction_type, currency_code ORDER BY occurred_on ASC;",
        ),
    ];

    for (name, sql) in queries {
        println!("\n**{name}:**");
        let mut stmt = conn.prepare(sql).expect("prep eqp");
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(3)?)))
            .expect("run eqp");
        for row in rows {
            let (id, detail) = row.expect("row");
            println!("- [{id}] {detail}");
        }
    }
    let _ = std::io::stdout().flush();
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let max_tier = args
        .iter()
        .position(|a| a == "--max-tier")
        .and_then(|idx| args.get(idx + 1))
        .map(String::as_str)
        .unwrap_or("1m");

    let temp = TempDir::new().expect("tempdir");
    let root = temp.path().to_path_buf();
    let paths = AppPaths::from_root(root.clone()).expect("paths");
    let key_hex = KeyStore::generate_hex_key();
    let ks = KeyStore::in_memory(Some(key_hex.clone()));

    let open_init_t0 = Instant::now();
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        "Benchmark Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init ws");
    let cold_init_ms = open_init_t0.elapsed().as_secs_f64() * 1000.0;

    // Seed accounts, FX, and extract IDs.
    let (acc_usd_id, acc_khr_id, exp_cat_id, inc_cat_id) = db
        .with_writer(|conn| {
            let u = create_account(
                conn,
                CreateAccountInput {
                    name: "Primary USD".to_string(),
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
                    opening_balance: Some("500000.00".to_string()),
                    opening_balance_date: Some("2025-12-01".to_string()),
                },
            )?;
            let k = create_account(
                conn,
                CreateAccountInput {
                    name: "Primary KHR".to_string(),
                    account_type: "ewallet".to_string(),
                    storage_group: None,
                    custom_group_label: None,
                    currency: "KHR".to_string(),
                    nature: None,
                    description: None,
                    is_spendable: Some(true),
                    allows_negative_balance: Some(false),
                    display_order: Some(2),
                    opened_on: Some("2025-12-01".to_string()),
                    opening_balance: Some("100000000.00".to_string()),
                    opening_balance_date: Some("2025-12-01".to_string()),
                },
            )?;
            upsert_exchange_rate(
                conn,
                UpsertExchangeRateInput {
                    base_currency: "USD".to_string(),
                    quote_currency: "KHR".to_string(),
                    rate: "4100.0000000000".to_string(),
                    effective_date: "2026-01-01".to_string(),
                    source: Some("manual".to_string()),
                },
            )?;
            upsert_exchange_rate(
                conn,
                UpsertExchangeRateInput {
                    base_currency: "KHR".to_string(),
                    quote_currency: "USD".to_string(),
                    rate: "0.0002439024".to_string(),
                    effective_date: "2026-01-01".to_string(),
                    source: Some("manual".to_string()),
                },
            )?;
            let exp = list_categories(conn, false, Some("expense"))?
                .into_iter()
                .next()
                .expect("exp cat");
            let inc = list_categories(conn, false, Some("income"))?
                .into_iter()
                .next()
                .expect("inc cat");
            Ok((u.id, k.id, exp.id, inc.id))
        })
        .expect("setup accounts");

    // Measure cold open on an already-initialized encrypted DB (mean over 5 opens).
    drop(db);
    let cold_open_stats = measure(1, 5, || {
        let p = AppPaths::from_root(root.clone()).expect("paths");
        let k = KeyStore::in_memory(Some(key_hex.clone()));
        let mgr = DatabaseManager::open(p, &k).expect("reopen");
        mgr.health_check().expect("health");
    });

    let db = DatabaseManager::open(AppPaths::from_root(root.clone()).expect("paths"), &ks)
        .expect("reopen main");

    println!("# XakuFinance 1.0.0 Raw Release Benchmark Output");
    println!(
        "- First open + schema migration + workspace init: {:.3} ms",
        cold_init_ms
    );
    println!(
        "- Existing encrypted DB cold open + quick_check + health_check (n={}): p50={:.3} ms, mean={:.3} ms",
        cold_open_stats.n, cold_open_stats.p50, cold_open_stats.mean
    );

    // Tier 1: 1,000 transactions
    let t1 = Instant::now();
    db.with_writer(|conn| {
        seed_batch(
            conn,
            1,
            1_000,
            &acc_usd_id,
            &acc_khr_id,
            &exp_cat_id,
            &inc_cat_id,
        );
        Ok(())
    })
    .expect("seed 1k");
    let e1 = t1.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n- Seed 1,000 transactions: {:.2} ms ({:.0} tx/s)",
        e1,
        1000.0 / (e1 / 1000.0)
    );
    run_tier_benchmarks(&db, "1,000 Transactions", &acc_usd_id, &exp_cat_id, 15);

    // Tier 2: 10,000 transactions (+9,000)
    let t2 = Instant::now();
    db.with_writer(|conn| {
        seed_batch(
            conn,
            1_001,
            10_000,
            &acc_usd_id,
            &acc_khr_id,
            &exp_cat_id,
            &inc_cat_id,
        );
        Ok(())
    })
    .expect("seed 10k");
    let e2 = t2.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n- Seed +9,000 transactions (to 10,000): {:.2} ms ({:.0} tx/s)",
        e2,
        9000.0 / (e2 / 1000.0)
    );
    run_tier_benchmarks(&db, "10,000 Transactions", &acc_usd_id, &exp_cat_id, 15);

    // 1,000-row Bulk CSV import into 10,000-tx workspace (apples-to-apples vs 0.1.0 baseline)
    let csv_path = temp.path().join("bench_import_1k.csv");
    {
        let mut f = File::create(&csv_path).expect("csv file");
        writeln!(f, "Date,Description,Amount,Category,Notes").expect("hdr");
        for i in 0..1_000 {
            let day = (i % 28) + 1;
            let month = (i % 12) + 1;
            writeln!(
                f,
                "2026-{month:02}-{day:02},CSV Bench Row {i},-{:.2},Groceries,bench import",
                5.0 + ((i % 90) as f64)
            )
            .expect("row");
        }
    }
    let st_t0 = Instant::now();
    let job = db
        .with_writer(|conn| {
            stage_import(
                conn,
                StageImportInput {
                    account_id: acc_usd_id.clone(),
                    file_path: csv_path.display().to_string(),
                    mapping: ColumnMapping {
                        date: "Date".to_string(),
                        amount: "Amount".to_string(),
                        title: "Description".to_string(),
                        category: Some("Category".to_string()),
                        notes: Some("Notes".to_string()),
                    },
                },
            )
        })
        .expect("stage 1k csv");
    let stage_ms = st_t0.elapsed().as_secs_f64() * 1000.0;

    let cm_t0 = Instant::now();
    let committed = db
        .with_writer(|conn| commit_import_job(conn, &job.id))
        .expect("commit 1k csv");
    let commit_ms = cm_t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n### Bulk 1,000-Row CSV Import (into 10k Workspace)\n- `stage_import` (parse + fingerprint + duplicate scan): {:.2} ms\n- `commit_import_job` ({} tx committed in single SQLite tx): {:.2} ms\n- **Total 1,000-row CSV import**: {:.2} ms",
        stage_ms, committed.imported_count, commit_ms, stage_ms + commit_ms
    );

    // Portable Encrypted Backup & Verify at ~11k rows
    let backup_zip = temp.path().join("bench_portable.zip");
    let bk_t0 = Instant::now();
    let bk = create_backup(&db, Some(&backup_zip), Some("bench-pass-123"), "manual")
        .expect("create backup");
    let bk_ms = bk_t0.elapsed().as_secs_f64() * 1000.0;
    let vf_t0 = Instant::now();
    let _vf = verify_backup(&db, &backup_zip, Some("bench-pass-123")).expect("verify backup");
    let vf_ms = vf_t0.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n### Encrypted Portable ZIP Backup (~11k Tx)\n- `create_backup` (online backup + Argon2id rekey + zip + verify): {:.2} ms ({:.2} KB)\n- `verify_backup` (unzip + SHA-256 + decrypt + full ledger reconcile): {:.2} ms",
        bk_ms, (bk.file_size_bytes as f64) / 1024.0, vf_ms
    );

    db.with_reader(|conn| {
        print_query_plans(conn);
        Ok(())
    })
    .expect("query plans");

    if max_tier == "10k" {
        return;
    }

    // Tier 3: 100,000 transactions (+88,9xx to reach 100k seeded index)
    let t3 = Instant::now();
    db.with_writer(|conn| {
        seed_batch(
            conn,
            10_001,
            100_000,
            &acc_usd_id,
            &acc_khr_id,
            &exp_cat_id,
            &inc_cat_id,
        );
        conn.execute_batch("ANALYZE;")?;
        Ok(())
    })
    .expect("seed 100k");
    let e3 = t3.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n- Seed +90,000 transactions (to ~100,000): {:.2} ms ({:.0} tx/s)",
        e3,
        90000.0 / (e3 / 1000.0)
    );
    let _ = std::io::stdout().flush();
    run_tier_benchmarks(&db, "100,000 Transactions", &acc_usd_id, &exp_cat_id, 10);

    if max_tier == "100k" {
        return;
    }

    // Tier 4: 1,000,000 transactions (+900,000)
    let t4 = Instant::now();
    db.with_writer(|conn| {
        seed_batch(
            conn,
            100_001,
            1_000_000,
            &acc_usd_id,
            &acc_khr_id,
            &exp_cat_id,
            &inc_cat_id,
        );
        conn.execute_batch("ANALYZE;")?;
        Ok(())
    })
    .expect("seed 1M");
    let e4 = t4.elapsed().as_secs_f64() * 1000.0;
    println!(
        "\n- Seed +900,000 transactions (to ~1,000,000): {:.2} ms ({:.0} tx/s)",
        e4,
        900000.0 / (e4 / 1000.0)
    );
    let _ = std::io::stdout().flush();
    run_tier_benchmarks(&db, "1,000,000 Transactions", &acc_usd_id, &exp_cat_id, 5);
}
