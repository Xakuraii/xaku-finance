use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::savings::{
    self, CreateSavingsGoalInput, GoalProjection, RecordContributionInput,
    SavingsContributionRecord, SavingsGoalRecord, UpdateSavingsGoalInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_savings_goals(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
) -> AppResult<Vec<SavingsGoalRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_reader(|conn| savings::list_savings_goals(conn, inc))
}

#[tauri::command]
pub async fn create_savings_goal(
    db: State<'_, DatabaseManager>,
    input: CreateSavingsGoalInput,
) -> AppResult<SavingsGoalRecord> {
    db.with_writer(|conn| savings::create_savings_goal(conn, input))
}

#[tauri::command]
pub async fn update_savings_goal(
    db: State<'_, DatabaseManager>,
    goal_id: String,
    input: UpdateSavingsGoalInput,
) -> AppResult<SavingsGoalRecord> {
    db.with_writer(|conn| savings::update_savings_goal(conn, &goal_id, input))
}

#[tauri::command]
pub async fn archive_savings_goal(
    db: State<'_, DatabaseManager>,
    goal_id: String,
) -> AppResult<SavingsGoalRecord> {
    db.with_writer(|conn| savings::archive_savings_goal(conn, &goal_id))
}

#[tauri::command]
pub async fn restore_savings_goal(
    db: State<'_, DatabaseManager>,
    goal_id: String,
) -> AppResult<SavingsGoalRecord> {
    db.with_writer(|conn| savings::restore_savings_goal(conn, &goal_id))
}

#[tauri::command]
pub async fn list_savings_contributions(
    db: State<'_, DatabaseManager>,
    goal_id: String,
) -> AppResult<Vec<SavingsContributionRecord>> {
    db.with_reader(|conn| savings::list_savings_contributions(conn, &goal_id))
}

#[tauri::command]
pub async fn record_savings_contribution(
    db: State<'_, DatabaseManager>,
    goal_id: String,
    input: RecordContributionInput,
) -> AppResult<SavingsContributionRecord> {
    db.with_writer(|conn| savings::record_savings_contribution(conn, &goal_id, input))
}

#[tauri::command]
pub async fn get_savings_projection(
    db: State<'_, DatabaseManager>,
    goal_id: String,
) -> AppResult<GoalProjection> {
    db.with_reader(|conn| savings::get_savings_projection(conn, &goal_id))
}
