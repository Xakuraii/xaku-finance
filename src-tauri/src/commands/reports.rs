use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::reports::{self, ReportParams, ReportResponse};
use crate::errors::AppResult;

#[tauri::command]
pub async fn get_income_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_income_report(conn, &p))
}

#[tauri::command]
pub async fn get_expense_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_expense_report(conn, &p))
}

#[tauri::command]
pub async fn get_category_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_category_report(conn, &p))
}

#[tauri::command]
pub async fn get_cash_flow_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_cash_flow_report(conn, &p))
}

#[tauri::command]
pub async fn get_trends_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_trends_report(conn, &p))
}

#[tauri::command]
pub async fn get_budget_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_writer(|conn| reports::get_budget_report(conn, &p))
}

#[tauri::command]
pub async fn get_savings_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_savings_report(conn, &p))
}

#[tauri::command]
pub async fn get_debt_report(
    db: State<'_, DatabaseManager>,
    params: Option<ReportParams>,
) -> AppResult<ReportResponse> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| reports::get_debt_report(conn, &p))
}
