use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::transfers::{self, CreateTransferInput, TransferRecord};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_transfers(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
) -> AppResult<Vec<TransferRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_reader(|conn| transfers::list_transfers(conn, inc))
}

#[tauri::command]
pub async fn get_transfer(
    db: State<'_, DatabaseManager>,
    transfer_id: String,
) -> AppResult<TransferRecord> {
    db.with_reader(|conn| transfers::get_transfer(conn, &transfer_id))
}

#[tauri::command]
pub async fn create_transfer(
    db: State<'_, DatabaseManager>,
    input: CreateTransferInput,
) -> AppResult<TransferRecord> {
    db.with_writer(|conn| transfers::create_transfer(conn, input))
}

#[tauri::command]
pub async fn archive_transfer(
    db: State<'_, DatabaseManager>,
    transfer_id: String,
    reason: String,
) -> AppResult<TransferRecord> {
    db.with_writer(|conn| transfers::archive_transfer(conn, &transfer_id, &reason))
}
