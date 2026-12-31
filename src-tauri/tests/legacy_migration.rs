use std::fs;
use std::path::PathBuf;

use serde_json::Value;
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, list_accounts, CreateAccountInput};
use xakufinance_lib::domain::dashboard::{get_dashboard, DashboardParams};
use xakufinance_lib::domain::transactions::{list_transactions, TransactionFilters};
use xakufinance_lib::migration::legacy_v1::{execute_legacy_migration, preview_legacy_export};
use xakufinance_lib::security::keystore::KeyStore;

fn fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("tests")
        .join("fixtures")
        .join("legacy_export_v1_sample.json")
}

fn open_temp_db() -> (TempDir, DatabaseManager) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open sqlcipher db");
    (temp, db)
}

#[test]
fn migrates_v0_1_0_fixture_with_exact_balance_and_count_parity() {
    let (_tmp, db) = open_temp_db();
    let path = fixture_path();

    let preview = preview_legacy_export(&path).expect("preview legacy export");
    assert_eq!(preview.format, "xakufinance-legacy-export-v1");
    assert_eq!(preview.schema_version, 1);
    assert_eq!(preview.source_app_version, "0.1.0");
    assert_eq!(preview.workspaces.len(), 1);
    assert_eq!(preview.workspaces[0].name, "Personal & Studio");
    assert_eq!(preview.workspaces[0].counts.get("accounts"), Some(&5));
    assert_eq!(preview.workspaces[0].counts.get("transactions"), Some(&63));

    let report = execute_legacy_migration(&db, &path, None).expect("execute legacy migration");
    assert_eq!(report.workspace_name, "Personal & Studio");
    assert_eq!(report.reporting_currency, "USD");
    assert!(report.ledger_balanced);
    assert!(report.foreign_keys_ok);
    assert_eq!(report.checked_entries, 63);
    assert_eq!(report.migrated_counts.get("accounts"), Some(&5));
    assert_eq!(report.migrated_counts.get("transactions"), Some(&63));
    assert_eq!(report.migrated_counts.get("journal_entries"), Some(&63));
    assert_eq!(report.migrated_counts.get("postings"), Some(&137));
    assert_eq!(report.migrated_counts.get("budgets"), Some(&5));
    assert_eq!(report.migrated_counts.get("savings_goals"), Some(&3));
    assert_eq!(report.migrated_counts.get("liabilities"), Some(&2));
    assert_eq!(report.account_checks.len(), 5);
    assert!(report.account_checks.iter().all(|c| c.matched));

    let ws = db
        .get_bootstrap_workspace()
        .expect("bootstrap")
        .expect("migrated workspace present");
    assert_eq!(ws.display_name, "Personal & Studio");
    assert_eq!(ws.ledger_seq, 63);

    db.with_writer(|conn| {
        let accounts = list_accounts(conn, true)?;
        assert_eq!(accounts.len(), 5);

        let tx_page = list_transactions(
            conn,
            &TransactionFilters {
                limit: Some(100),
                include_archived: Some(true),
                ..Default::default()
            },
        )?;
        assert_eq!(tx_page.results.len(), 63);

        let dash = get_dashboard(conn, &DashboardParams::default())?;
        assert_eq!(dash.currency, "USD");
        assert_eq!(dash.balances.len(), 2);
        Ok(())
    })
    .expect("query migrated workspace");
}

#[test]
fn migration_over_existing_workspace_creates_recovery_backup() {
    let (_tmp, db) = open_temp_db();
    db.initialize_workspace(
        "Existing Pre-Migration Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init existing ws");

    db.with_writer(|conn| {
        create_account(
            conn,
            CreateAccountInput {
                name: "Existing Checking".to_string(),
                account_type: "checking".to_string(),
                storage_group: None,
                custom_group_label: None,
                currency: "USD".to_string(),
                nature: None,
                description: None,
                is_spendable: Some(true),
                allows_negative_balance: Some(false),
                display_order: None,
                opened_on: None,
                opening_balance: Some("250.00".to_string()),
                opening_balance_date: None,
            },
        )?;
        Ok(())
    })
    .expect("seed existing account");

    let report =
        execute_legacy_migration(&db, &fixture_path(), None).expect("migrate over existing db");
    let rec_path_str = report
        .recovery_backup_path
        .expect("expected pre_migration recovery backup path");
    assert!(
        PathBuf::from(&rec_path_str).exists(),
        "recovery backup file should exist on disk at {rec_path_str}"
    );

    let ws = db
        .get_bootstrap_workspace()
        .expect("bootstrap")
        .expect("workspace");
    assert_eq!(ws.display_name, "Personal & Studio");
}

#[test]
fn tampered_checksum_aborts_without_modifying_live_db() {
    let (tmp, db) = open_temp_db();
    db.initialize_workspace(
        "Untouched Original Vault".to_string(),
        "USD".to_string(),
        "en-US".to_string(),
        "UTC".to_string(),
        "dark".to_string(),
        1,
    )
    .expect("init original ws");

    let raw = fs::read_to_string(fixture_path()).expect("read fixture");
    let mut json: Value = serde_json::from_str(&raw).expect("parse fixture json");
    let balances = json["workspaces"][0]["summary_checksums"]["account_balances"]
        .as_object_mut()
        .expect("account_balances object");
    let first_key = balances
        .keys()
        .next()
        .expect("at least one account")
        .clone();
    let orig_bal = balances[&first_key]["balance_minor"].as_i64().expect("i64");
    balances[&first_key]["balance_minor"] = Value::from(orig_bal + 1);

    let tampered_path = tmp.path().join("tampered_legacy_export.json");
    fs::write(
        &tampered_path,
        serde_json::to_string_pretty(&json).expect("serialize"),
    )
    .expect("write tampered json");

    let err = execute_legacy_migration(&db, &tampered_path, None)
        .expect_err("tampered balance checksum must abort migration");
    assert!(
        err.to_string().contains("Balance drift"),
        "unexpected error: {err}"
    );

    // Live DB must remain untouched with original workspace.
    let ws = db
        .get_bootstrap_workspace()
        .expect("bootstrap")
        .expect("original workspace preserved");
    assert_eq!(ws.display_name, "Untouched Original Vault");
    assert_eq!(ws.ledger_seq, 0);
}
