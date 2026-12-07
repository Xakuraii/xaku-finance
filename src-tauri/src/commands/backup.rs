use std::path::Path;

use tauri::State;

use crate::backup::service::{
    self, BackupRecordDto, BackupSettings, BackupVerificationReport, RestoreReport,
    UpdateBackupSettingsInput,
};
use crate::database::connection::DatabaseManager;
use crate::errors::AppResult;
use crate::security::applock::AppLockState;

#[tauri::command]
pub async fn create_backup(
    db: State<'_, DatabaseManager>,
    destination_path: Option<String>,
    passphrase: Option<String>,
    backup_type: Option<String>,
) -> AppResult<BackupRecordDto> {
    let dest_opt = destination_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(Path::new);
    let b_type = backup_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("manual");

    let created = service::create_backup(&db, dest_opt, passphrase.as_deref(), b_type)?;
    if matches!(b_type, "daily" | "weekly" | "monthly" | "exit") {
        let settings = db.with_reader(service::get_backup_settings)?;
        let _ = service::prune_automatic_backups(&db, settings.retention_count)?;
    }
    Ok(created)
}

#[tauri::command]
pub async fn verify_backup(
    db: State<'_, DatabaseManager>,
    file_path: String,
    passphrase: Option<String>,
) -> AppResult<BackupVerificationReport> {
    service::verify_backup(&db, Path::new(file_path.trim()), passphrase.as_deref())
}

#[tauri::command]
pub async fn restore_backup(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    file_path: String,
    passphrase: Option<String>,
) -> AppResult<RestoreReport> {
    let report = service::restore_backup(&db, Path::new(file_path.trim()), passphrase.as_deref())?;
    app_lock.reload_from_db(&db)?;
    Ok(report)
}

#[tauri::command]
pub async fn list_backups(db: State<'_, DatabaseManager>) -> AppResult<Vec<BackupRecordDto>> {
    db.with_reader(service::list_backups)
}

#[tauri::command]
pub async fn delete_backup(
    db: State<'_, DatabaseManager>,
    backup_id: String,
    delete_file: Option<bool>,
) -> AppResult<()> {
    db.with_writer(|conn| service::delete_backup(conn, &backup_id, delete_file.unwrap_or(true)))
}

#[tauri::command]
pub async fn get_backup_settings(db: State<'_, DatabaseManager>) -> AppResult<BackupSettings> {
    db.with_reader(service::get_backup_settings)
}

#[tauri::command]
pub async fn update_backup_settings(
    db: State<'_, DatabaseManager>,
    input: UpdateBackupSettingsInput,
) -> AppResult<BackupSettings> {
    let updated = db.with_writer(|conn| service::update_backup_settings(conn, input))?;
    let _ = service::prune_automatic_backups(&db, updated.retention_count)?;
    Ok(updated)
}

#[tauri::command]
pub async fn run_scheduled_backup_if_due(
    db: State<'_, DatabaseManager>,
) -> AppResult<Option<BackupRecordDto>> {
    service::run_scheduled_backup_if_due(&db)
}
