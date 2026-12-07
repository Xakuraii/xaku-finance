use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::budgets::{
    self, BudgetOverview, BudgetPeriodRecord, BudgetRecord, CreateBudgetInput,
    CreateFinancialPeriodInput, FinancialPeriodRecord, UpdateBudgetInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_financial_periods(
    db: State<'_, DatabaseManager>,
) -> AppResult<Vec<FinancialPeriodRecord>> {
    db.with_reader(budgets::list_financial_periods)
}

#[tauri::command]
pub async fn create_financial_period(
    db: State<'_, DatabaseManager>,
    input: CreateFinancialPeriodInput,
) -> AppResult<FinancialPeriodRecord> {
    db.with_writer(|conn| budgets::create_financial_period(conn, input))
}

#[tauri::command]
pub async fn list_budgets(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
) -> AppResult<Vec<BudgetRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_writer(|conn| budgets::list_budgets(conn, inc))
}

#[tauri::command]
pub async fn create_budget(
    db: State<'_, DatabaseManager>,
    input: CreateBudgetInput,
) -> AppResult<BudgetRecord> {
    db.with_writer(|conn| budgets::create_budget(conn, input))
}

#[tauri::command]
pub async fn update_budget(
    db: State<'_, DatabaseManager>,
    budget_id: String,
    input: UpdateBudgetInput,
) -> AppResult<BudgetRecord> {
    db.with_writer(|conn| budgets::update_budget(conn, &budget_id, input))
}

#[tauri::command]
pub async fn archive_budget(
    db: State<'_, DatabaseManager>,
    budget_id: String,
) -> AppResult<BudgetRecord> {
    db.with_writer(|conn| budgets::archive_budget(conn, &budget_id))
}

#[tauri::command]
pub async fn list_budget_periods(
    db: State<'_, DatabaseManager>,
    budget_id: String,
) -> AppResult<Vec<BudgetPeriodRecord>> {
    db.with_reader(|conn| budgets::list_budget_periods(conn, &budget_id))
}

#[tauri::command]
pub async fn close_budget_period(
    db: State<'_, DatabaseManager>,
    budget_id: String,
    period_id: Option<String>,
) -> AppResult<BudgetPeriodRecord> {
    db.with_writer(|conn| budgets::close_budget_period(conn, &budget_id, period_id.as_deref()))
}

#[tauri::command]
pub async fn get_budget_overview(
    db: State<'_, DatabaseManager>,
    currency: Option<String>,
) -> AppResult<BudgetOverview> {
    db.with_writer(|conn| budgets::get_budget_overview(conn, currency.as_deref()))
}
