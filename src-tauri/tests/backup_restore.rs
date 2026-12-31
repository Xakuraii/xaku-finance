use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::PathBuf;

use tempfile::TempDir;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use xakufinance_lib::backup::service::{
    create_backup, list_backups, prune_automatic_backups, restore_backup, update_backup_settings,
    verify_backup, UpdateBackupSettingsInput,
};
use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::domain::accounts::{create_account, list_accounts, CreateAccountInput};
use xakufinance_lib::domain::categories::list_categories;
use xakufinance_lib::domain::ledger::reconcile_ledger;
use xakufinance_lib::domain::transactions::{
    create_transaction, list_transactions, CreateTransactionInput, TransactionFilters,
};
use xakufinance_lib::security::keystore::KeyStore;

fn setup_machine(name: &str) -> (TempDir, DatabaseManager) {
    let temp = TempDir::new().expect("tempdir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("paths");
    let ks = KeyStore::in_memory(Some(KeyStore::generate_hex_key()));
    let db = DatabaseManager::open(paths, &ks).expect("open db");
    db.initialize_workspace(
        name.to_string(),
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
fn portable_encrypted_zip_roundtrip_and_cross_device_restore() {
    let (tmp_a, db_a) = setup_machine("Vault Alpha");
    db_a.with_writer(|conn| {
        let acc = create_account(
            conn,
            CreateAccountInput {
                name: "ABA Personal USD".to_string(),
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
                opening_balance: Some("1234.56".to_string()),
                opening_balance_date: Some("2026-12-01".to_string()),
            },
        )?;

        let expense_cat = list_categories(conn, false, Some("expense"))?
            .into_iter()
            .next()
            .expect("default expense category");

        create_transaction(
            conn,
            CreateTransactionInput {
                account_id: acc.id,
                transaction_type: "expense".to_string(),
                amount: "14.56".to_string(),
                currency: None,
                occurred_on: "2026-12-02".to_string(),
                title: "Coffee Beans".to_string(),
                description: None,
                notes: None,
                merchant: Some("Brown Roastery".to_string()),
                category_id: Some(expense_cat.id),
                necessity: Some("lifestyle".to_string()),
                status: Some("completed".to_string()),
                splits: None,
                tags: None,
            },
        )?;
        Ok(())
    })
    .expect("seed alpha data");

    let backup_zip = tmp_a.path().join("portable_alpha.zip");
    let record = create_backup(&db_a, Some(&backup_zip), Some("correct-horse-99"), "manual")
        .expect("create portable encrypted backup");
    assert!(record.is_encrypted);
    assert!(record.is_portable);
    assert_eq!(record.verification_status, "verified");
    assert!(backup_zip.exists());

    // Inspect raw .zip contents to verify encryption & manifest presence.
    {
        let file = File::open(&backup_zip).expect("open zip");
        let mut archive = ZipArchive::new(file).expect("parse zip");
        assert!(archive.by_name("manifest.json").is_ok());

        let mut db_bytes = Vec::new();
        {
            let mut db_entry = archive
                .by_name("finance.db")
                .expect("finance.db inside zip");
            db_entry
                .read_to_end(&mut db_bytes)
                .expect("read raw db bytes");
        }
        assert!(
            !db_bytes.windows(15).any(|w| w == b"SQLite format 3"),
            "backup database must not expose plaintext SQLite header"
        );
        assert!(
            !db_bytes.windows(16).any(|w| w == b"ABA Personal USD"),
            "backup database must not expose plaintext account names"
        );
    }

    // Machine B uses a completely independent OS master key.
    let (_tmp_b, db_b) = setup_machine("Machine B Pre-Existing");

    let wrong_err = verify_backup(&db_b, &backup_zip, Some("wrong-passphrase"))
        .expect_err("wrong passphrase must fail verification");
    assert!(
        wrong_err.to_string().to_lowercase().contains("passphrase"),
        "unexpected wrong-pass error: {wrong_err}"
    );

    let verified = verify_backup(&db_b, &backup_zip, Some("correct-horse-99"))
        .expect("verify with right passphrase");
    assert!(verified.valid);
    assert!(verified.ledger_balanced);
    assert!(verified.foreign_keys_ok);

    let restored = restore_backup(&db_b, &backup_zip, Some("correct-horse-99"))
        .expect("cross-device restore on machine B");
    assert!(restored.ledger_balanced);
    let pre_restore_path = restored
        .pre_restore_backup_path
        .expect("pre_restore safety backup should be created");
    assert!(PathBuf::from(&pre_restore_path).exists());

    let ws_b = db_b
        .get_bootstrap_workspace()
        .expect("bootstrap")
        .expect("restored workspace");
    assert_eq!(ws_b.display_name, "Vault Alpha");

    db_b.with_reader(|conn| {
        let accounts = list_accounts(conn, false)?;
        assert_eq!(accounts.len(), 1);
        assert_eq!(accounts[0].name, "ABA Personal USD");
        assert_eq!(accounts[0].balance_minor, 122_000);

        let txns = list_transactions(
            conn,
            &TransactionFilters {
                limit: Some(50),
                ..Default::default()
            },
        )?;
        assert!(txns.results.iter().any(|t| t.title == "Coffee Beans"));

        let recon = reconcile_ledger(conn)?;
        assert!(recon.balanced);

        let restore_rows: i64 = conn.query_row(
            "SELECT COUNT(*) FROM restore_record WHERE status = 'completed';",
            [],
            |r| r.get(0),
        )?;
        assert_eq!(restore_rows, 1);
        Ok(())
    })
    .expect("verify machine B restored state");
}

#[test]
fn tampered_backup_archive_rejected_without_touching_live_db() {
    let (tmp_a, db_a) = setup_machine("Source Vault");
    let (_tmp_b, db_b) = setup_machine("Protected Target Vault");

    let clean_zip = tmp_a.path().join("clean.zip");
    create_backup(&db_a, Some(&clean_zip), Some("pass-12345"), "manual").expect("create backup");

    let tampered_zip = tmp_a.path().join("tampered.zip");
    {
        let src_file = File::open(&clean_zip).expect("open clean");
        let mut src = ZipArchive::new(src_file).expect("read src zip");

        let mut manifest_bytes = Vec::new();
        src.by_name("manifest.json")
            .expect("manifest")
            .read_to_end(&mut manifest_bytes)
            .expect("read manifest");

        let mut db_bytes = Vec::new();
        src.by_name("finance.db")
            .expect("finance.db")
            .read_to_end(&mut db_bytes)
            .expect("read db");
        db_bytes[0] ^= 0xFF;

        let dst_file = File::create(&tampered_zip).expect("create tampered zip");
        let mut writer = ZipWriter::new(dst_file);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        writer.start_file("manifest.json", opts).expect("start");
        writer.write_all(&manifest_bytes).expect("write manifest");
        writer.start_file("finance.db", opts).expect("start db");
        writer.write_all(&db_bytes).expect("write tampered db");
        writer.finish().expect("finish");
    }

    let err_v = verify_backup(&db_b, &tampered_zip, Some("pass-12345"))
        .expect_err("tampered archive must fail verify");
    assert!(
        err_v.to_string().contains("SHA-256 mismatch"),
        "got: {err_v}"
    );

    let err_r = restore_backup(&db_b, &tampered_zip, Some("pass-12345"))
        .expect_err("tampered archive must fail restore");
    assert!(
        err_r.to_string().contains("SHA-256 mismatch"),
        "got: {err_r}"
    );

    let ws_b = db_b
        .get_bootstrap_workspace()
        .expect("bootstrap")
        .expect("target workspace preserved");
    assert_eq!(ws_b.display_name, "Protected Target Vault");
}

#[test]
fn automatic_backup_retention_pruning_preserves_manual_backups() {
    let (tmp, db) = setup_machine("Retention Vault");

    db.with_writer(|conn| {
        update_backup_settings(
            conn,
            UpdateBackupSettingsInput {
                auto_enabled: Some(true),
                frequency: Some("daily".to_string()),
                backup_on_exit: Some(false),
                retention_count: Some(2),
            },
        )?;
        Ok(())
    })
    .expect("update backup settings");

    let manual_path = tmp.path().join("keep_manual.zip");
    let manual = create_backup(&db, Some(&manual_path), Some("manual-pass-99"), "manual")
        .expect("create manual backup");

    let mut daily_records = Vec::new();
    for _ in 0..4 {
        daily_records.push(create_backup(&db, None, None, "daily").expect("create daily backup"));
        std::thread::sleep(std::time::Duration::from_millis(15));
    }

    let pruned = prune_automatic_backups(&db, 2).expect("prune auto backups");
    assert_eq!(pruned, 2);

    let remaining = db.with_reader(list_backups).expect("list backups");
    let remaining_daily: Vec<_> = remaining
        .iter()
        .filter(|b| b.backup_type == "daily")
        .collect();
    let remaining_manual: Vec<_> = remaining
        .iter()
        .filter(|b| b.backup_type == "manual")
        .collect();

    assert_eq!(remaining_daily.len(), 2);
    assert_eq!(remaining_manual.len(), 1);
    assert_eq!(remaining_manual[0].id, manual.id);
    assert!(PathBuf::from(&manual.file_path).exists());

    // Confirm the pruned old daily zip files were removed from disk.
    for old in &daily_records[..2] {
        assert!(
            !fs::metadata(&old.file_path).is_ok(),
            "pruned backup {} should be deleted from disk",
            old.file_path
        );
    }
    for kept in &daily_records[2..] {
        assert!(
            PathBuf::from(&kept.file_path).exists(),
            "retained backup {} should remain on disk",
            kept.file_path
        );
    }
}
