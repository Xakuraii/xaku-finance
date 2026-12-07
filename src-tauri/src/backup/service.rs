use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use argon2::{Algorithm, Argon2, Params, Version};
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use rand::rngs::OsRng;
use rand::RngCore;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::database::connection::DatabaseManager;
use crate::database::migrations;
use crate::domain::ledger::reconcile_ledger;
use crate::errors::{AppError, AppResult};

const BACKUP_FORMAT_V1: &str = "xakufinance-backup-v1";
const BACKUP_SETTINGS_KEY: &str = "backup_settings";
const SUPPORTED_SCHEMA_VERSION: i64 = 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KdfMetadata {
    pub algorithm: String,
    pub salt_hex: String,
    pub m_cost: u32,
    pub t_cost: u32,
    pub p_cost: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupManifest {
    pub format: String,
    pub schema_version: i64,
    pub app_version: String,
    pub backup_id: String,
    pub backup_type: String,
    pub created_at: String,
    pub is_encrypted: bool,
    pub is_portable: bool,
    pub kdf: Option<KdfMetadata>,
    pub db_file: String,
    pub db_sha256: String,
    pub db_size_bytes: u64,
    pub record_counts: HashMap<String, usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BackupRecordDto {
    pub id: String,
    pub backup_type: String,
    pub file_path: String,
    pub file_size_bytes: i64,
    pub sha256: String,
    pub is_encrypted: bool,
    pub is_portable: bool,
    pub schema_version: i64,
    pub verification_status: String,
    pub status: String,
    pub error_message: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BackupVerificationReport {
    pub valid: bool,
    pub manifest: BackupManifest,
    pub ledger_balanced: bool,
    pub checked_entries: usize,
    pub foreign_keys_ok: bool,
    pub archive_sha256: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RestoreReport {
    pub restored_at: String,
    pub source_path: String,
    pub pre_restore_backup_path: Option<String>,
    pub schema_version: i64,
    pub ledger_balanced: bool,
    pub checked_entries: usize,
    pub record_counts: HashMap<String, usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupSettings {
    pub auto_enabled: bool,
    pub frequency: String, // "daily" | "weekly" | "monthly"
    pub backup_on_exit: bool,
    pub retention_count: usize,
    pub last_auto_backup_at: Option<String>,
}

impl Default for BackupSettings {
    fn default() -> Self {
        Self {
            auto_enabled: true,
            frequency: "daily".to_string(),
            backup_on_exit: false,
            retention_count: 10,
            last_auto_backup_at: None,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateBackupSettingsInput {
    pub auto_enabled: Option<bool>,
    pub frequency: Option<String>,
    pub backup_on_exit: Option<bool>,
    pub retention_count: Option<usize>,
}

struct TempDbCleanup {
    base_path: PathBuf,
}

impl Drop for TempDbCleanup {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.base_path);
        for suffix in ["-wal", "-shm"] {
            let mut s = self.base_path.as_os_str().to_os_string();
            s.push(suffix);
            let _ = fs::remove_file(PathBuf::from(s));
        }
    }
}

fn validate_backup_type(backup_type: &str) -> AppResult<()> {
    match backup_type {
        "manual" | "daily" | "weekly" | "monthly" | "pre_restore" | "pre_migration"
        | "pre_update" | "exit" => Ok(()),
        _ => Err(AppError::validation_field(
            "backup_type",
            format!("Unsupported backup_type '{backup_type}'"),
        )),
    }
}

fn generate_salt_kdf() -> KdfMetadata {
    let mut salt = [0u8; 16];
    OsRng.fill_bytes(&mut salt);
    KdfMetadata {
        algorithm: "argon2id".to_string(),
        salt_hex: hex::encode(salt),
        m_cost: 19_456,
        t_cost: 2,
        p_cost: 1,
    }
}

fn derive_portable_key_hex(passphrase: &str, kdf: &KdfMetadata) -> AppResult<String> {
    if kdf.algorithm != "argon2id" {
        return Err(AppError::Encryption(format!(
            "Unsupported backup KDF algorithm '{}'",
            kdf.algorithm
        )));
    }
    let salt_bytes = hex::decode(&kdf.salt_hex)
        .map_err(|e| AppError::Encryption(format!("Corrupt KDF salt in backup manifest: {e}")))?;
    let params = Params::new(kdf.m_cost, kdf.t_cost, kdf.p_cost, Some(32))
        .map_err(|e| AppError::Encryption(format!("Invalid Argon2id parameters: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut out = [0u8; 32];
    argon2
        .hash_password_into(passphrase.as_bytes(), &salt_bytes, &mut out)
        .map_err(|e| AppError::Encryption(format!("Backup key derivation failed: {e}")))?;
    Ok(hex::encode(out))
}

fn sha256_file(path: &Path) -> AppResult<(String, u64)> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total: u64 = 0;
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total += n as u64;
    }
    Ok((hex::encode(hasher.finalize()), total))
}

fn collect_record_counts(conn: &Connection) -> AppResult<HashMap<String, usize>> {
    let mut counts = HashMap::new();
    for (k, sql) in [
        ("accounts", "SELECT COUNT(*) FROM account;"),
        ("transactions", "SELECT COUNT(*) FROM txn_transaction;"),
        ("journal_entries", "SELECT COUNT(*) FROM journal_entry;"),
        ("budgets", "SELECT COUNT(*) FROM budget;"),
        ("savings_goals", "SELECT COUNT(*) FROM savings_goal;"),
        ("liabilities", "SELECT COUNT(*) FROM liability;"),
    ] {
        let n: i64 = conn.query_row(sql, [], |r| r.get(0))?;
        counts.insert(k.to_string(), usize::try_from(n).unwrap_or(0));
    }
    Ok(counts)
}

fn read_manifest_from_zip(archive: &mut ZipArchive<File>) -> AppResult<BackupManifest> {
    let mut manifest_entry = archive.by_name("manifest.json").map_err(|_| {
        AppError::validation_field(
            "file_path",
            "Backup archive is missing required manifest.json",
        )
    })?;
    let mut raw = String::new();
    manifest_entry.read_to_string(&mut raw)?;
    let manifest: BackupManifest = serde_json::from_str(&raw).map_err(|e| {
        AppError::validation_field("file_path", format!("Invalid backup manifest.json: {e}"))
    })?;

    if manifest.format != BACKUP_FORMAT_V1 {
        return Err(AppError::validation_field(
            "file_path",
            format!(
                "Unsupported backup format '{}'; expected '{}'",
                manifest.format, BACKUP_FORMAT_V1
            ),
        ));
    }
    if manifest.db_file != "finance.db" {
        return Err(AppError::validation_field(
            "file_path",
            format!("Unexpected backup database entry '{}'", manifest.db_file),
        ));
    }
    if manifest.schema_version > SUPPORTED_SCHEMA_VERSION {
        return Err(AppError::validation_field(
            "file_path",
            format!(
                "Backup schema version v{} is newer than this application supports (v{})",
                manifest.schema_version, SUPPORTED_SCHEMA_VERSION
            ),
        ));
    }

    Ok(manifest)
}

fn extract_and_verify_db(
    db: &DatabaseManager,
    zip_path: &Path,
    passphrase: Option<&str>,
    stage_path: &Path,
    run_migrations_if_needed: bool,
) -> AppResult<(BackupManifest, String, String, usize)> {
    if !zip_path.exists() {
        return Err(AppError::NotFound(format!(
            "Backup archive not found: {}",
            zip_path.display()
        )));
    }

    let (archive_sha256, _) = sha256_file(zip_path)?;
    let zip_file = File::open(zip_path)?;
    let mut archive = ZipArchive::new(zip_file).map_err(|e| {
        AppError::validation_field("file_path", format!("Invalid ZIP backup archive: {e}"))
    })?;

    let manifest = read_manifest_from_zip(&mut archive)?;

    {
        let mut db_entry = archive.by_name(&manifest.db_file).map_err(|_| {
            AppError::validation_field(
                "file_path",
                format!("Backup archive is missing '{}'", manifest.db_file),
            )
        })?;
        let mut out = File::create(stage_path)?;
        std::io::copy(&mut db_entry, &mut out)?;
        out.sync_all()?;
    }

    let (actual_db_sha, _) = sha256_file(stage_path)?;
    if actual_db_sha != manifest.db_sha256 {
        return Err(AppError::validation(format!(
            "Backup database SHA-256 mismatch (archive may be corrupted or tampered): expected {}, got {}",
            manifest.db_sha256, actual_db_sha
        )));
    }

    let source_key_hex = if manifest.is_portable {
        let pass = passphrase
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                AppError::validation_field(
                    "passphrase",
                    "This portable backup requires its encryption passphrase",
                )
            })?;
        let kdf = manifest.kdf.as_ref().ok_or_else(|| {
            AppError::Encryption(
                "Portable backup manifest is missing KDF derivation metadata".into(),
            )
        })?;
        derive_portable_key_hex(pass, kdf)?
    } else {
        db.key_hex().to_string()
    };

    let mut conn = DatabaseManager::open_configured_connection(
        stage_path,
        &source_key_hex,
        !run_migrations_if_needed,
    )
    .map_err(|_| {
        AppError::Encryption("Incorrect backup passphrase or unreadable encrypted database".into())
    })?;

    let quick: String = conn.query_row("PRAGMA quick_check;", [], |r| r.get(0))?;
    if quick != "ok" {
        return Err(AppError::Database(format!(
            "Backup database quick_check failed: {quick}"
        )));
    }

    {
        let mut fk_stmt = conn.prepare("PRAGMA foreign_key_check;")?;
        let mut rows = fk_stmt.query([])?;
        if rows.next()?.is_some() {
            return Err(AppError::Database(
                "Backup database failed referential integrity check".into(),
            ));
        }
    }

    if run_migrations_if_needed {
        migrations::run_migrations(&mut conn)?;
    }

    let recon = reconcile_ledger(&conn)?;
    if !recon.balanced {
        return Err(AppError::validation(format!(
            "Backup failed double-entry ledger reconciliation: {}",
            recon.drift_details.join("; ")
        )));
    }

    Ok((
        manifest,
        source_key_hex,
        archive_sha256,
        recon.checked_entries,
    ))
}

pub fn create_backup(
    db: &DatabaseManager,
    destination_path: Option<&Path>,
    passphrase: Option<&str>,
    backup_type: &str,
) -> AppResult<BackupRecordDto> {
    validate_backup_type(backup_type)?;

    let clean_pass = passphrase.map(str::trim).filter(|s| !s.is_empty());
    let (is_portable, kdf_opt, target_key_hex) = if let Some(pass) = clean_pass {
        if pass.len() < 8 {
            return Err(AppError::validation_field(
                "passphrase",
                "Backup passphrase must be at least 8 characters",
            ));
        }
        let kdf = generate_salt_kdf();
        let key_hex = derive_portable_key_hex(pass, &kdf)?;
        (true, Some(kdf), key_hex)
    } else {
        if backup_type == "manual" {
            return Err(AppError::validation_field(
                "passphrase",
                "A passphrase of at least 8 characters is required for portable manual backups",
            ));
        }
        (false, None, db.key_hex().to_string())
    };

    let backup_id = uuid::Uuid::new_v4().to_string();
    let now_dt = Utc::now();
    let created_at = now_dt.to_rfc3339();

    let stage_path = db
        .paths()
        .temp_dir
        .join(format!("backup_stage_{backup_id}.db"));
    let _stage_cleanup = TempDbCleanup {
        base_path: stage_path.clone(),
    };

    // Snapshot the live SQLCipher DB safely using SQLite's online backup API.
    let (schema_version, record_counts) = db.with_writer(|live_conn| {
        let _ = live_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        let schema_ver = migrations::current_schema_version(live_conn)?;
        let counts = collect_record_counts(live_conn)?;

        let mut stage_conn =
            DatabaseManager::open_configured_connection(&stage_path, db.key_hex(), false)?;
        let backup = rusqlite::backup::Backup::new(live_conn, &mut stage_conn)?;
        backup.run_to_completion(100, Duration::from_millis(5), None)?;
        drop(backup);
        drop(stage_conn);

        Ok((schema_ver, counts))
    })?;

    // Reopen snapshot, convert to DELETE journal mode (clean single file), and rekey if portable.
    {
        let stage_conn =
            DatabaseManager::open_configured_connection(&stage_path, db.key_hex(), false)?;
        stage_conn.execute_batch("PRAGMA journal_mode = DELETE; PRAGMA quick_check;")?;
        if is_portable {
            let rekey_sql = format!("PRAGMA rekey = \"x'{target_key_hex}'\";");
            stage_conn.execute_batch(&rekey_sql)?;
        }
        drop(stage_conn);
    }

    // Remove any sidecar files created before switching to DELETE mode.
    for suffix in ["-wal", "-shm"] {
        let mut s = stage_path.as_os_str().to_os_string();
        s.push(suffix);
        let _ = fs::remove_file(PathBuf::from(s));
    }

    // Verify snapshot opens cleanly under the target encryption key before archiving.
    {
        let verify_conn =
            DatabaseManager::open_configured_connection(&stage_path, &target_key_hex, true)?;
        let quick: String = verify_conn.query_row("PRAGMA quick_check;", [], |r| r.get(0))?;
        if quick != "ok" {
            return Err(AppError::Database(format!(
                "Backup snapshot failed quick_check: {quick}"
            )));
        }
    }

    let (db_sha256, db_size_bytes) = sha256_file(&stage_path)?;
    let manifest = BackupManifest {
        format: BACKUP_FORMAT_V1.to_string(),
        schema_version,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        backup_id: backup_id.clone(),
        backup_type: backup_type.to_string(),
        created_at: created_at.clone(),
        is_encrypted: true,
        is_portable,
        kdf: kdf_opt,
        db_file: "finance.db".to_string(),
        db_sha256,
        db_size_bytes,
        record_counts,
    };

    let dest_path = match destination_path {
        Some(p) => {
            if let Some(parent) = p.parent() {
                fs::create_dir_all(parent)?;
            }
            p.to_path_buf()
        }
        None => {
            let dir = if matches!(backup_type, "pre_restore" | "pre_migration" | "pre_update") {
                &db.paths().recovery_backups_dir
            } else {
                &db.paths().auto_backups_dir
            };
            let ts = now_dt.format("%Y%m%d_%H%M%S_%3f");
            dir.join(format!("xakufinance_backup_{backup_type}_{ts}.zip"))
        }
    };

    let tmp_zip_path = PathBuf::from(format!("{}.tmp", dest_path.display()));
    {
        let file = File::create(&tmp_zip_path)?;
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .unix_permissions(0o600);

        let manifest_bytes = serde_json::to_vec_pretty(&manifest)
            .map_err(|e| AppError::Internal(format!("Serialize backup manifest: {e}")))?;
        zip.start_file("manifest.json", options)
            .map_err(|e| AppError::Internal(format!("Write manifest to zip: {e}")))?;
        zip.write_all(&manifest_bytes)?;

        zip.start_file("finance.db", options)
            .map_err(|e| AppError::Internal(format!("Write database to zip: {e}")))?;
        let mut db_reader = File::open(&stage_path)?;
        std::io::copy(&mut db_reader, &mut zip)?;

        let finished = zip
            .finish()
            .map_err(|e| AppError::Internal(format!("Finalize zip archive: {e}")))?;
        finished.sync_all()?;
    }

    if dest_path.exists() {
        let _ = fs::remove_file(&dest_path);
    }
    fs::rename(&tmp_zip_path, &dest_path)?;

    // End-to-end verification of the written .zip before recording it as verified.
    let verified = verify_backup(db, &dest_path, clean_pass)?;
    if !verified.valid {
        return Err(AppError::Database(
            "Written backup failed post-write integrity verification".into(),
        ));
    }

    let (archive_sha256, archive_size) = sha256_file(&dest_path)?;
    let archive_size_i64 = i64::try_from(archive_size).unwrap_or(i64::MAX);
    let dest_str = dest_path.display().to_string();

    db.with_writer(|conn| {
        conn.execute(
            "INSERT INTO backup_record
                (id, backup_type, file_path, file_size_bytes, sha256, is_encrypted, is_portable,
                 schema_version, verification_status, status, error_message, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, 'verified', 'completed', NULL, ?8);",
            params![
                backup_id,
                backup_type,
                dest_str,
                archive_size_i64,
                archive_sha256,
                i64::from(is_portable),
                schema_version,
                created_at,
            ],
        )?;
        Ok(())
    })?;

    Ok(BackupRecordDto {
        id: backup_id,
        backup_type: backup_type.to_string(),
        file_path: dest_str,
        file_size_bytes: archive_size_i64,
        sha256: archive_sha256,
        is_encrypted: true,
        is_portable,
        schema_version,
        verification_status: "verified".to_string(),
        status: "completed".to_string(),
        error_message: None,
        created_at,
    })
}

pub fn verify_backup(
    db: &DatabaseManager,
    zip_path: &Path,
    passphrase: Option<&str>,
) -> AppResult<BackupVerificationReport> {
    let stage_path = db
        .paths()
        .temp_dir
        .join(format!("verify_stage_{}.db", uuid::Uuid::new_v4()));
    let _cleanup = TempDbCleanup {
        base_path: stage_path.clone(),
    };

    let (manifest, _key_hex, archive_sha256, checked_entries) =
        extract_and_verify_db(db, zip_path, passphrase, &stage_path, false)?;

    Ok(BackupVerificationReport {
        valid: true,
        manifest,
        ledger_balanced: true,
        checked_entries,
        foreign_keys_ok: true,
        archive_sha256,
    })
}

pub fn restore_backup(
    db: &DatabaseManager,
    zip_path: &Path,
    passphrase: Option<&str>,
) -> AppResult<RestoreReport> {
    let stage_path = db
        .paths()
        .temp_dir
        .join(format!("restore_stage_{}.db", uuid::Uuid::new_v4()));
    let _cleanup = TempDbCleanup {
        base_path: stage_path.clone(),
    };

    let (manifest, source_key_hex, _archive_sha256, checked_entries) =
        extract_and_verify_db(db, zip_path, passphrase, &stage_path, true)?;

    // Collect post-migration schema version & record counts before rekeying.
    let (schema_version, record_counts) = {
        let conn =
            DatabaseManager::open_configured_connection(&stage_path, &source_key_hex, false)?;
        let sv = migrations::current_schema_version(&conn)?;
        let counts = collect_record_counts(&conn)?;
        drop(conn);
        (sv, counts)
    };

    // Create a pre-restore safety backup if a workspace already exists in the live DB.
    let has_workspace = db.get_bootstrap_workspace()?.is_some();
    let pre_restore_backup_path = if has_workspace {
        Some(create_backup(db, None, None, "pre_restore")?.file_path)
    } else {
        None
    };

    // Re-key the verified staged DB to the local machine's master key so the app can open it normally.
    let local_key_hex = db.key_hex().to_string();
    {
        let conn =
            DatabaseManager::open_configured_connection(&stage_path, &source_key_hex, false)?;
        conn.execute_batch("PRAGMA journal_mode = DELETE;")?;
        if source_key_hex != local_key_hex {
            let rekey_sql = format!("PRAGMA rekey = \"x'{local_key_hex}'\";");
            conn.execute_batch(&rekey_sql)?;
        }
        drop(conn);
    }

    for suffix in ["-wal", "-shm"] {
        let mut s = stage_path.as_os_str().to_os_string();
        s.push(suffix);
        let _ = fs::remove_file(PathBuf::from(s));
    }

    // Confirm re-keyed file opens cleanly under local machine key before atomic swap.
    {
        let check_conn =
            DatabaseManager::open_configured_connection(&stage_path, &local_key_hex, true)?;
        let quick: String = check_conn.query_row("PRAGMA quick_check;", [], |r| r.get(0))?;
        if quick != "ok" {
            return Err(AppError::Database(format!(
                "Re-keyed restore stage failed quick_check: {quick}"
            )));
        }
    }

    let raw_recovery = db.replace_database_atomically(&stage_path, "pre_restore_raw")?;
    let effective_pre_restore =
        pre_restore_backup_path.or_else(|| raw_recovery.map(|p| p.display().to_string()));

    let restored_at = Utc::now().to_rfc3339();
    let source_str = zip_path.display().to_string();

    db.with_writer(|conn| {
        conn.execute(
            "INSERT INTO restore_record
                (id, source_path, backup_id, pre_restore_path, status, error_message, created_at)
             VALUES (?1, ?2, ?3, ?4, 'completed', NULL, ?5);",
            params![
                uuid::Uuid::new_v4().to_string(),
                source_str,
                manifest.backup_id,
                effective_pre_restore,
                restored_at,
            ],
        )?;
        Ok(())
    })?;

    Ok(RestoreReport {
        restored_at,
        source_path: source_str,
        pre_restore_backup_path: effective_pre_restore,
        schema_version,
        ledger_balanced: true,
        checked_entries,
        record_counts,
    })
}

pub fn list_backups(conn: &Connection) -> AppResult<Vec<BackupRecordDto>> {
    let mut stmt = conn.prepare(
        "SELECT id, backup_type, file_path, file_size_bytes, sha256, is_encrypted, is_portable,
                schema_version, verification_status, status, error_message, created_at
         FROM backup_record
         ORDER BY created_at DESC;",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(BackupRecordDto {
                id: r.get(0)?,
                backup_type: r.get(1)?,
                file_path: r.get(2)?,
                file_size_bytes: r.get(3)?,
                sha256: r.get(4)?,
                is_encrypted: r.get::<_, i64>(5)? != 0,
                is_portable: r.get::<_, i64>(6)? != 0,
                schema_version: r.get(7)?,
                verification_status: r.get(8)?,
                status: r.get(9)?,
                error_message: r.get(10)?,
                created_at: r.get(11)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn delete_backup(conn: &mut Connection, backup_id: &str, delete_file: bool) -> AppResult<()> {
    let file_path: Option<String> = conn
        .query_row(
            "SELECT file_path FROM backup_record WHERE id = ?1;",
            params![backup_id],
            |r| r.get(0),
        )
        .optional()?;

    let Some(path_str) = file_path else {
        return Err(AppError::NotFound(format!(
            "Backup record {backup_id} not found"
        )));
    };

    if delete_file {
        match fs::remove_file(Path::new(&path_str)) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(AppError::Io(e)),
        }
    }

    conn.execute(
        "DELETE FROM backup_record WHERE id = ?1;",
        params![backup_id],
    )?;
    Ok(())
}

pub fn get_backup_settings(conn: &Connection) -> AppResult<BackupSettings> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM app_settings WHERE key = ?1;",
            params![BACKUP_SETTINGS_KEY],
            |r| r.get(0),
        )
        .optional()?;

    match raw {
        Some(json) => {
            let parsed: BackupSettings = serde_json::from_str(&json).map_err(|e| {
                AppError::Database(format!("Corrupt backup_settings configuration: {e}"))
            })?;
            Ok(parsed)
        }
        None => Ok(BackupSettings::default()),
    }
}

pub fn update_backup_settings(
    conn: &mut Connection,
    input: UpdateBackupSettingsInput,
) -> AppResult<BackupSettings> {
    let mut current = get_backup_settings(conn)?;
    if let Some(enabled) = input.auto_enabled {
        current.auto_enabled = enabled;
    }
    if let Some(ref freq) = input.frequency {
        if !matches!(freq.as_str(), "daily" | "weekly" | "monthly") {
            return Err(AppError::validation_field(
                "frequency",
                "Backup frequency must be 'daily', 'weekly', or 'monthly'",
            ));
        }
        current.frequency = freq.clone();
    }
    if let Some(on_exit) = input.backup_on_exit {
        current.backup_on_exit = on_exit;
    }
    if let Some(ret) = input.retention_count {
        current.retention_count = ret.clamp(1, 100);
    }

    save_backup_settings(conn, &current)?;
    Ok(current)
}

fn save_backup_settings(conn: &Connection, settings: &BackupSettings) -> AppResult<()> {
    let json = serde_json::to_string(settings)
        .map_err(|e| AppError::Internal(format!("Serialize backup_settings: {e}")))?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO app_settings (key, value_json, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET
            value_json = excluded.value_json,
            updated_at = excluded.updated_at;",
        params![BACKUP_SETTINGS_KEY, json, now],
    )?;
    Ok(())
}

/// Remove older automatic backups beyond `retention_count`, leaving manual and recovery backups untouched.
pub fn prune_automatic_backups(db: &DatabaseManager, retention_count: usize) -> AppResult<usize> {
    let keep = retention_count.clamp(1, 100);
    let to_delete: Vec<(String, String)> = db.with_reader(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, file_path
             FROM backup_record
             WHERE backup_type IN ('daily', 'weekly', 'monthly', 'exit')
             ORDER BY created_at DESC, rowid DESC;",
        )?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows.into_iter().skip(keep).collect())
    })?;

    let mut pruned = 0usize;
    for (id, file_path) in to_delete {
        db.with_writer(|conn| {
            let _ = delete_backup(conn, &id, true);
            Ok(())
        })?;
        // Ensure file removal even if DB row was missing for any reason.
        let _ = fs::remove_file(Path::new(&file_path));
        pruned += 1;
    }
    Ok(pruned)
}

pub fn run_scheduled_backup_if_due(db: &DatabaseManager) -> AppResult<Option<BackupRecordDto>> {
    if db.get_bootstrap_workspace()?.is_none() {
        return Ok(None);
    }

    let mut settings = db.with_reader(get_backup_settings)?;
    if !settings.auto_enabled {
        return Ok(None);
    }

    let interval = match settings.frequency.as_str() {
        "weekly" => ChronoDuration::days(7),
        "monthly" => ChronoDuration::days(30),
        _ => ChronoDuration::days(1),
    };

    let now = Utc::now();
    let is_due = match settings.last_auto_backup_at.as_deref() {
        None => true,
        Some(ts) => match DateTime::parse_from_rfc3339(ts) {
            Ok(last) => now.signed_duration_since(last.with_timezone(&Utc)) >= interval,
            Err(_) => true,
        },
    };

    if !is_due {
        return Ok(None);
    }

    let created = create_backup(db, None, None, &settings.frequency)?;
    settings.last_auto_backup_at = Some(now.to_rfc3339());
    db.with_writer(|conn| save_backup_settings(conn, &settings))?;
    let _ = prune_automatic_backups(db, settings.retention_count)?;

    Ok(Some(created))
}
