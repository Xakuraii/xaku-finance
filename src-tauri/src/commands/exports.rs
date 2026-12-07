use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::exports::{self, DataExportRecord, ExportDataInput};
use crate::errors::AppResult;

#[tauri::command]
pub async fn export_data(
    db: State<'_, DatabaseManager>,
    input: ExportDataInput,
) -> AppResult<DataExportRecord> {
    db.with_writer(|conn| exports::export_data(conn, input))
}

#[tauri::command]
pub async fn list_exports(db: State<'_, DatabaseManager>) -> AppResult<Vec<DataExportRecord>> {
    db.with_reader(exports::list_exports)
}
