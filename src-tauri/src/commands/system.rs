use serde::{Deserialize, Serialize};
use tauri::State;

use crate::database::connection::{DatabaseManager, HealthReport, WorkspaceBootstrap};
use crate::errors::AppResult;
use crate::security::applock::AppLockState;

#[derive(Debug, Clone, Serialize)]
pub struct AppInfoResponse {
    pub app_name: String,
    pub version: String,
    pub schema_version: i64,
    pub cipher_version: String,
    pub data_dir: String,
    pub is_initialized: bool,
    pub is_locked: bool,
    pub platform: String,
    pub workspace: Option<WorkspaceBootstrap>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct InitializeWorkspaceInput {
    pub display_name: Option<String>,
    pub reporting_currency: Option<String>,
    pub locale: Option<String>,
    pub timezone: Option<String>,
    pub theme: Option<String>,
    pub week_start: Option<i64>,
}

#[tauri::command]
pub async fn get_app_info(
    db: State<'_, DatabaseManager>,
    app_lock: State<'_, AppLockState>,
) -> AppResult<AppInfoResponse> {
    let bootstrap = match db.get_bootstrap_workspace()? {
        Some(ws) => Some(ws),
        None => Some(db.initialize_workspace(
            "Personal Workspace".to_string(),
            "USD".to_string(),
            "en-US".to_string(),
            "UTC".to_string(),
            "dark".to_string(),
            1,
        )?),
    };
    let schema_version = db.schema_version()?;
    Ok(AppInfoResponse {
        app_name: "XakuFinance".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        schema_version,
        cipher_version: db.cipher_version().to_string(),
        data_dir: db.paths().root.display().to_string(),
        is_initialized: bootstrap.is_some(),
        is_locked: app_lock.is_locked(),
        platform: std::env::consts::OS.to_string(),
        workspace: bootstrap,
    })
}

#[tauri::command]
pub async fn health_check(db: State<'_, DatabaseManager>) -> AppResult<HealthReport> {
    db.health_check()
}

#[tauri::command]
pub async fn initialize_workspace(
    db: State<'_, DatabaseManager>,
    input: InitializeWorkspaceInput,
) -> AppResult<AppInfoResponse> {
    let display_name = input
        .display_name
        .unwrap_or_else(|| "Personal Workspace".to_string());
    let reporting_currency = input
        .reporting_currency
        .unwrap_or_else(|| "USD".to_string());
    let locale = input.locale.unwrap_or_else(|| "en-US".to_string());
    let timezone = input.timezone.unwrap_or_else(|| "UTC".to_string());
    let theme = input.theme.unwrap_or_else(|| "dark".to_string());
    let week_start = input.week_start.unwrap_or(1);

    let bootstrap = db.initialize_workspace(
        display_name,
        reporting_currency,
        locale,
        timezone,
        theme,
        week_start,
    )?;
    let schema_version = db.schema_version()?;

    Ok(AppInfoResponse {
        app_name: "XakuFinance".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        schema_version,
        cipher_version: db.cipher_version().to_string(),
        data_dir: db.paths().root.display().to_string(),
        is_initialized: true,
        is_locked: false,
        platform: std::env::consts::OS.to_string(),
        workspace: Some(bootstrap),
    })
}
