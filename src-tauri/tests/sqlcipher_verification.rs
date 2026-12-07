use std::fs;

use rusqlite::Connection;
use tempfile::TempDir;

use xakufinance_lib::config::paths::AppPaths;
use xakufinance_lib::database::connection::DatabaseManager;
use xakufinance_lib::security::keystore::KeyStore;

#[test]
fn sqlcipher_encrypts_database_and_enforces_durability_pragmas() {
    let temp = TempDir::new().expect("create temp dir");
    let paths = AppPaths::from_root(temp.path().to_path_buf()).expect("create app paths");
    let key_hex = KeyStore::generate_hex_key();
    let keystore = KeyStore::in_memory(Some(key_hex.clone()));

    let db = DatabaseManager::open(paths.clone(), &keystore).expect("open encrypted db");

    // 1. SQLCipher must report a non-empty cipher version.
    assert!(
        !db.cipher_version().trim().is_empty(),
        "cipher_version must not be empty"
    );

    // 2. Health check must confirm WAL, FULL synchronous, foreign_keys=ON, and quick_check=ok.
    let health = db.health_check().expect("health check");
    assert!(health.ok, "health check failed: {health:?}");
    assert!(health.integrity_ok);
    assert!(health.foreign_keys_ok);
    assert_eq!(health.journal_mode.to_ascii_lowercase(), "wal");
    assert_eq!(health.synchronous, 2); // FULL

    // 3. Persist data through DatabaseManager.
    let ws = db
        .initialize_workspace(
            "Test Local Vault".to_string(),
            "KHR".to_string(),
            "en-US".to_string(),
            "Asia/Phnom_Penh".to_string(),
            "dark".to_string(),
            1,
        )
        .expect("initialize workspace");
    assert_eq!(ws.display_name, "Test Local Vault");
    assert_eq!(ws.reporting_currency, "KHR");

    // Concurrent read connection sees committed state and enforces read-only mode.
    {
        let read_conn = db.open_read_connection().expect("open read conn");
        let name: String = read_conn
            .query_row(
                "SELECT display_name FROM app_bootstrap_state WHERE id = 1;",
                [],
                |r| r.get(0),
            )
            .expect("read display_name");
        assert_eq!(name, "Test Local Vault");
        let write_attempt = read_conn.execute("DELETE FROM app_bootstrap_state WHERE id = 1;", []);
        assert!(
            write_attempt.is_err(),
            "read-only connection must reject writes"
        );
    }

    // Close DB cleanly so all WAL pages are checkpointed into finance.db on disk.
    db.close_for_swap().expect("close_for_swap");
    drop(db);

    // 4. Raw bytes on disk MUST NOT contain the unencrypted SQLite header or plaintext strings.
    let raw_bytes = fs::read(&paths.db_path).expect("read finance.db bytes");
    assert!(
        raw_bytes.len() >= 4096,
        "encrypted database file should contain at least one SQLite page"
    );
    assert!(
        !raw_bytes.starts_with(b"SQLite format 3\0"),
        "database header appears unencrypted!"
    );
    assert!(
        !raw_bytes
            .windows("Test Local Vault".len())
            .any(|w| w == b"Test Local Vault"),
        "plaintext workspace name leaked into database file!"
    );

    // 5. Opening without a key or with the wrong key MUST fail.
    let unkeyed = Connection::open(&paths.db_path).expect("open handle");
    let unkeyed_query = unkeyed.query_row("SELECT count(*) FROM sqlite_master;", [], |r| {
        r.get::<_, i64>(0)
    });
    assert!(
        unkeyed_query.is_err(),
        "opening encrypted DB without key must fail"
    );
    drop(unkeyed);

    let wrong_key = KeyStore::generate_hex_key();
    assert_ne!(wrong_key, key_hex);
    let wrong_attempt =
        DatabaseManager::open_configured_connection(&paths.db_path, &wrong_key, false);
    assert!(
        wrong_attempt.is_err(),
        "opening encrypted DB with wrong key must fail"
    );

    // 6. Re-opening with the original key succeeds and recovers persisted data.
    let reopened = DatabaseManager::open(paths, &keystore).expect("reopen with right key");
    let recovered = reopened
        .get_bootstrap_workspace()
        .expect("query bootstrap")
        .expect("workspace exists");
    assert_eq!(recovered.workspace_id, ws.workspace_id);
    assert_eq!(recovered.display_name, "Test Local Vault");
    assert_eq!(recovered.reporting_currency, "KHR");
}
