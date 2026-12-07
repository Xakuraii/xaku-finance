use std::path::Path;

use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::errors::AppResult;
use crate::migration::legacy_v1::{
    execute_legacy_migration as run_legacy_migration, preview_legacy_export,
    LegacyMigrationPreview, LegacyMigrationReport,
};
use crate::security::applock::AppLockState;

#[tauri::command]
pub async fn preview_legacy_migration(file_path: String) -> AppResult<LegacyMigrationPreview> {
    preview_legacy_export(Path::new(file_path.trim()))
}

#[tauri::command]
pub async fn execute_legacy_migration(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
    file_path: String,
    workspace_id: Option<String>,
) -> AppResult<LegacyMigrationReport> {
    let report = run_legacy_migration(
        &db,
        Path::new(file_path.trim()),
        workspace_id.as_deref().filter(|s| !s.trim().is_empty()),
    )?;
    app_lock.reload_from_db(&db)?;
    Ok(report)
}
