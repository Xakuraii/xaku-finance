use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::debts::{
    self, CreateLiabilityInput, DebtInterestRecord, DebtProjection, DebtRepaymentRecord,
    LiabilityRecord, RecordAccruedInterestInput, RecordRepaymentInput, UpdateLiabilityInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_liabilities(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
) -> AppResult<Vec<LiabilityRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_reader(|conn| debts::list_liabilities(conn, inc))
}

#[tauri::command]
pub async fn create_liability(
    db: State<'_, DatabaseManager>,
    input: CreateLiabilityInput,
) -> AppResult<LiabilityRecord> {
    db.with_writer(|conn| debts::create_liability(conn, input))
}

#[tauri::command]
pub async fn update_liability(
    db: State<'_, DatabaseManager>,
    liability_id: String,
    input: UpdateLiabilityInput,
) -> AppResult<LiabilityRecord> {
    db.with_writer(|conn| debts::update_liability(conn, &liability_id, input))
}

#[tauri::command]
pub async fn archive_liability(
    db: State<'_, DatabaseManager>,
    liability_id: String,
) -> AppResult<LiabilityRecord> {
    db.with_writer(|conn| debts::archive_liability(conn, &liability_id))
}

#[tauri::command]
pub async fn restore_liability(
    db: State<'_, DatabaseManager>,
    liability_id: String,
) -> AppResult<LiabilityRecord> {
    db.with_writer(|conn| debts::restore_liability(conn, &liability_id))
}

#[tauri::command]
pub async fn list_debt_repayments(
    db: State<'_, DatabaseManager>,
    liability_id: String,
) -> AppResult<Vec<DebtRepaymentRecord>> {
    db.with_reader(|conn| debts::list_debt_repayments(conn, &liability_id))
}

#[tauri::command]
pub async fn record_debt_repayment(
    db: State<'_, DatabaseManager>,
    liability_id: String,
    input: RecordRepaymentInput,
) -> AppResult<DebtRepaymentRecord> {
    db.with_writer(|conn| debts::record_debt_repayment(conn, &liability_id, input))
}

#[tauri::command]
pub async fn list_debt_interest(
    db: State<'_, DatabaseManager>,
    liability_id: String,
) -> AppResult<Vec<DebtInterestRecord>> {
    db.with_reader(|conn| debts::list_debt_interest(conn, &liability_id))
}

#[tauri::command]
pub async fn record_accrued_interest(
    db: State<'_, DatabaseManager>,
    liability_id: String,
    input: RecordAccruedInterestInput,
) -> AppResult<DebtInterestRecord> {
    db.with_writer(|conn| debts::record_accrued_interest(conn, &liability_id, input))
}

#[tauri::command]
pub async fn get_debt_projection(
    db: State<'_, DatabaseManager>,
    liability_id: String,
    monthly_payment: Option<String>,
) -> AppResult<DebtProjection> {
    db.with_reader(|conn| {
        debts::get_debt_projection(conn, &liability_id, monthly_payment.as_deref())
    })
}
