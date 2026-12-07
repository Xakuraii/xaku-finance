use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::accounts::{
    self, AccountRecord, ArchiveAccountInput, CreateAccountInput, SetOpeningBalanceInput,
    UpdateAccountInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_accounts(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
) -> AppResult<Vec<AccountRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_reader(|conn| accounts::list_accounts(conn, inc))
}

#[tauri::command]
pub async fn get_account(
    db: State<'_, DatabaseManager>,
    account_id: String,
) -> AppResult<AccountRecord> {
    db.with_reader(|conn| accounts::get_account(conn, &account_id))
}

#[tauri::command]
pub async fn create_account(
    db: State<'_, DatabaseManager>,
    input: CreateAccountInput,
) -> AppResult<AccountRecord> {
    db.with_writer(|conn| accounts::create_account(conn, input))
}

#[tauri::command]
pub async fn update_account(
    db: State<'_, DatabaseManager>,
    account_id: String,
    input: UpdateAccountInput,
) -> AppResult<AccountRecord> {
    db.with_writer(|conn| accounts::update_account(conn, &account_id, input))
}

#[tauri::command]
pub async fn archive_account(
    db: State<'_, DatabaseManager>,
    account_id: String,
    input: Option<ArchiveAccountInput>,
) -> AppResult<AccountRecord> {
    let payload = input.unwrap_or(ArchiveAccountInput {
        reason: None,
        acknowledge_balance: Some(false),
    });
    db.with_writer(|conn| accounts::archive_account(conn, &account_id, payload))
}

#[tauri::command]
pub async fn restore_account(
    db: State<'_, DatabaseManager>,
    account_id: String,
) -> AppResult<AccountRecord> {
    db.with_writer(|conn| accounts::restore_account(conn, &account_id))
}

#[tauri::command]
pub async fn set_opening_balance(
    db: State<'_, DatabaseManager>,
    account_id: String,
    input: SetOpeningBalanceInput,
) -> AppResult<AccountRecord> {
    db.with_writer(|conn| accounts::set_opening_balance(conn, &account_id, input))
}
