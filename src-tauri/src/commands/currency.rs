use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::currency::{
    self, CurrencyInfo, ExchangeRateRecord, UpsertCurrencyInput, UpsertExchangeRateInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_currencies(
    db: State<'_, DatabaseManager>,
    include_inactive: Option<bool>,
) -> AppResult<Vec<CurrencyInfo>> {
    let inc = include_inactive.unwrap_or(false);
    db.with_reader(|conn| currency::list_currencies(conn, inc))
}

#[tauri::command]
pub async fn upsert_currency(
    db: State<'_, DatabaseManager>,
    input: UpsertCurrencyInput,
) -> AppResult<CurrencyInfo> {
    db.with_writer(|conn| currency::upsert_currency(conn, input))
}

#[tauri::command]
pub async fn list_exchange_rates(
    db: State<'_, DatabaseManager>,
    base_currency: Option<String>,
    quote_currency: Option<String>,
) -> AppResult<Vec<ExchangeRateRecord>> {
    db.with_reader(|conn| {
        currency::list_exchange_rates(conn, base_currency.as_deref(), quote_currency.as_deref())
    })
}

#[tauri::command]
pub async fn upsert_exchange_rate(
    db: State<'_, DatabaseManager>,
    input: UpsertExchangeRateInput,
) -> AppResult<ExchangeRateRecord> {
    db.with_writer(|conn| currency::upsert_exchange_rate(conn, input))
}
