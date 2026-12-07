use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::analytics::{
    self, CreateRecurringObligationInput, DailyAllowanceResponse, EmergencyFundProjection,
    EmergencyFundStatus, NetWorthHistoryResponse, NetWorthResponse, RecurringObligationRecord,
    SafeToSpendResponse, UpdateEmergencyFundConfigInput, UpdateRecurringObligationInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_recurring_obligations(
    db: State<'_, DatabaseManager>,
    include_inactive: Option<bool>,
) -> AppResult<Vec<RecurringObligationRecord>> {
    let inc = include_inactive.unwrap_or(false);
    db.with_reader(|conn| analytics::list_recurring_obligations(conn, inc))
}

#[tauri::command]
pub async fn create_recurring_obligation(
    db: State<'_, DatabaseManager>,
    input: CreateRecurringObligationInput,
) -> AppResult<RecurringObligationRecord> {
    db.with_writer(|conn| analytics::create_recurring_obligation(conn, input))
}

#[tauri::command]
pub async fn update_recurring_obligation(
    db: State<'_, DatabaseManager>,
    id: String,
    input: UpdateRecurringObligationInput,
) -> AppResult<RecurringObligationRecord> {
    db.with_writer(|conn| analytics::update_recurring_obligation(conn, &id, input))
}

#[tauri::command]
pub async fn delete_recurring_obligation(
    db: State<'_, DatabaseManager>,
    id: String,
) -> AppResult<()> {
    db.with_writer(|conn| analytics::delete_recurring_obligation(conn, &id))
}

#[tauri::command]
pub async fn get_net_worth(
    db: State<'_, DatabaseManager>,
    currency: Option<String>,
    as_of: Option<String>,
) -> AppResult<NetWorthResponse> {
    db.with_writer(|conn| analytics::get_net_worth(conn, currency.as_deref(), as_of.as_deref()))
}

#[tauri::command]
pub async fn get_net_worth_history(
    db: State<'_, DatabaseManager>,
    currency: Option<String>,
    from: Option<String>,
    to: Option<String>,
    granularity: Option<String>,
) -> AppResult<NetWorthHistoryResponse> {
    db.with_reader(|conn| {
        analytics::get_net_worth_history(
            conn,
            currency.as_deref(),
            from.as_deref(),
            to.as_deref(),
            granularity.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn get_safe_to_spend(
    db: State<'_, DatabaseManager>,
    currency: Option<String>,
    horizon_days: Option<i64>,
) -> AppResult<SafeToSpendResponse> {
    db.with_reader(|conn| analytics::get_safe_to_spend(conn, currency.as_deref(), horizon_days))
}

#[tauri::command]
pub async fn get_daily_allowance(
    db: State<'_, DatabaseManager>,
    currency: Option<String>,
    period_kind: Option<String>,
) -> AppResult<DailyAllowanceResponse> {
    db.with_writer(|conn| {
        analytics::get_daily_allowance(conn, currency.as_deref(), period_kind.as_deref())
    })
}

#[tauri::command]
pub async fn get_emergency_fund_status(
    db: State<'_, DatabaseManager>,
) -> AppResult<EmergencyFundStatus> {
    db.with_writer(analytics::get_emergency_fund_status)
}

#[tauri::command]
pub async fn update_emergency_fund_config(
    db: State<'_, DatabaseManager>,
    input: UpdateEmergencyFundConfigInput,
) -> AppResult<EmergencyFundStatus> {
    db.with_writer(|conn| analytics::update_emergency_fund_config(conn, input))
}

#[tauri::command]
pub async fn get_emergency_fund_projection(
    db: State<'_, DatabaseManager>,
    monthly_contribution: String,
) -> AppResult<EmergencyFundProjection> {
    db.with_writer(|conn| analytics::get_emergency_fund_projection(conn, &monthly_contribution))
}
