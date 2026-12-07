use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::insights::{self, FinancialInsight};
use crate::errors::AppResult;

#[tauri::command]
pub async fn get_insights(db: State<'_, DatabaseManager>) -> AppResult<Vec<FinancialInsight>> {
    db.with_writer(insights::get_insights)
}
