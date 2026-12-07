use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::ledger::{self, ReconciliationReport};
use crate::domain::transactions::{
    self, CreateTransactionInput, PaginatedTransactions, TransactionAuditRecord,
    TransactionFilters, TransactionRecord, UpdateTransactionInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_transactions(
    db: State<'_, DatabaseManager>,
    filters: Option<TransactionFilters>,
) -> AppResult<PaginatedTransactions> {
    let f = filters.unwrap_or_default();
    db.with_reader(|conn| transactions::list_transactions(conn, &f))
}

#[tauri::command]
pub async fn get_transaction(
    db: State<'_, DatabaseManager>,
    transaction_id: String,
) -> AppResult<TransactionRecord> {
    db.with_reader(|conn| transactions::get_transaction(conn, &transaction_id))
}

#[tauri::command]
pub async fn create_transaction(
    db: State<'_, DatabaseManager>,
    input: CreateTransactionInput,
) -> AppResult<TransactionRecord> {
    db.with_writer(|conn| transactions::create_transaction(conn, input))
}

#[tauri::command]
pub async fn update_transaction(
    db: State<'_, DatabaseManager>,
    transaction_id: String,
    input: UpdateTransactionInput,
) -> AppResult<TransactionRecord> {
    db.with_writer(|conn| transactions::update_transaction(conn, &transaction_id, input))
}

#[tauri::command]
pub async fn archive_transaction(
    db: State<'_, DatabaseManager>,
    transaction_id: String,
    reason: String,
) -> AppResult<TransactionRecord> {
    db.with_writer(|conn| transactions::archive_transaction(conn, &transaction_id, &reason))
}

#[tauri::command]
pub async fn restore_transaction(
    db: State<'_, DatabaseManager>,
    transaction_id: String,
    reason: Option<String>,
) -> AppResult<TransactionRecord> {
    db.with_writer(|conn| {
        transactions::restore_transaction(conn, &transaction_id, reason.as_deref())
    })
}

#[tauri::command]
pub async fn get_transaction_audit(
    db: State<'_, DatabaseManager>,
    transaction_id: String,
) -> AppResult<Vec<TransactionAuditRecord>> {
    db.with_reader(|conn| transactions::get_transaction_audit(conn, &transaction_id))
}

#[tauri::command]
pub async fn reconcile_ledger(db: State<'_, DatabaseManager>) -> AppResult<ReconciliationReport> {
    db.with_reader(ledger::reconcile_ledger)
}
