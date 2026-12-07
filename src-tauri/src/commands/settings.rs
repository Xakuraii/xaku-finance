use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::settings::{
    self, ResetLocalDataResult, StorageDiagnostics, UpdateWorkspaceSettingsInput,
    WorkspaceSettingsData, WorkspaceSummaryData,
};
use crate::errors::AppResult;
use crate::security::applock::{self, AppLockState, AppLockStatus, SetAppLockInput};

#[tauri::command]
pub async fn get_workspace_settings(
    db: State<'_, DatabaseManager>,
) -> AppResult<WorkspaceSettingsData> {
    db.with_reader(settings::get_workspace_settings)
}

#[tauri::command]
pub async fn update_workspace_settings(
    db: State<'_, DatabaseManager>,
    input: UpdateWorkspaceSettingsInput,
) -> AppResult<WorkspaceSettingsData> {
    db.with_writer(|conn| settings::update_workspace_settings(conn, input))
}

#[tauri::command]
pub async fn get_workspace_summary(
    db: State<'_, DatabaseManager>,
) -> AppResult<WorkspaceSummaryData> {
    db.with_reader(settings::get_workspace_summary)
}

#[tauri::command]
pub async fn get_storage_diagnostics(
    db: State<'_, DatabaseManager>,
) -> AppResult<StorageDiagnostics> {
    let paths = db.paths();
    let cipher_version = db.cipher_version().to_string();
    db.with_reader(|conn| {
        settings::get_storage_diagnostics(
            conn,
            &paths.db_path,
            &paths.auto_backups_dir,
            &cipher_version,
        )
    })
}

#[tauri::command]
pub async fn reset_local_data(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    confirm_phrase: String,
) -> AppResult<ResetLocalDataResult> {
    let res = db.with_writer(|conn| settings::reset_local_data(conn, &confirm_phrase))?;
    app_lock.set_locked(false);
    Ok(res)
}

#[tauri::command]
pub async fn get_app_lock_status(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
) -> AppResult<AppLockStatus> {
    db.with_reader(|conn| app_lock.status(conn))
}

#[tauri::command]
pub async fn set_app_lock(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    input: SetAppLockInput,
) -> AppResult<AppLockStatus> {
    db.with_writer(|conn| applock::set_app_lock(conn, &app_lock, input))
}

#[tauri::command]
pub async fn unlock_app(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    secret: String,
) -> AppResult<AppLockStatus> {
    db.with_reader(|conn| applock::unlock_app(conn, &app_lock, &secret))
}

#[tauri::command]
pub async fn lock_app_now(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
) -> AppResult<AppLockStatus> {
    db.with_reader(|conn| applock::lock_app_now(conn, &app_lock))
}

#[tauri::command]
pub async fn disable_app_lock(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    current_secret: Option<String>,
) -> AppResult<AppLockStatus> {
    db.with_writer(|conn| applock::disable_app_lock(conn, &app_lock, current_secret.as_deref()))
}
