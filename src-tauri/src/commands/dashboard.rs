use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::dashboard::{self, DashboardParams, DashboardResponse, WidgetLayoutItem};
use crate::errors::AppResult;

#[tauri::command]
pub async fn get_dashboard(
    db: State<'_, DatabaseManager>,
    params: Option<DashboardParams>,
) -> AppResult<DashboardResponse> {
    let p = params.unwrap_or_default();
    db.with_writer(|conn| dashboard::get_dashboard(conn, &p))
}

#[tauri::command]
pub async fn get_dashboard_layout(
    db: State<'_, DatabaseManager>,
) -> AppResult<Vec<WidgetLayoutItem>> {
    db.with_reader(dashboard::get_dashboard_layout)
}

#[tauri::command]
pub async fn save_dashboard_layout(
    db: State<'_, DatabaseManager>,
    widgets: Vec<WidgetLayoutItem>,
) -> AppResult<Vec<WidgetLayoutItem>> {
    db.with_writer(|conn| dashboard::save_dashboard_layout(conn, widgets))
}

#[tauri::command]
pub async fn reset_dashboard_layout(
    db: State<'_, DatabaseManager>,
) -> AppResult<Vec<WidgetLayoutItem>> {
    db.with_writer(dashboard::reset_dashboard_layout)
}
