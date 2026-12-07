use chrono::NaiveDate;
use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::tags::{self, CreateTagInput, TagAnalyticsResponse, TagRecord, UpdateTagInput};
use crate::errors::{AppError, AppResult};

#[tauri::command]
pub async fn list_tags(db: State<'_, DatabaseManager>) -> AppResult<Vec<TagRecord>> {
    db.with_reader(tags::list_tags)
}

#[tauri::command]
pub async fn create_tag(
    db: State<'_, DatabaseManager>,
    input: CreateTagInput,
) -> AppResult<TagRecord> {
    db.with_writer(|conn| tags::create_tag(conn, input))
}

#[tauri::command]
pub async fn update_tag(
    db: State<'_, DatabaseManager>,
    tag_id: String,
    input: UpdateTagInput,
) -> AppResult<TagRecord> {
    db.with_writer(|conn| tags::update_tag(conn, &tag_id, input))
}

#[tauri::command]
pub async fn delete_tag(db: State<'_, DatabaseManager>, tag_id: String) -> AppResult<()> {
    db.with_writer(|conn| tags::delete_tag(conn, &tag_id))
}

#[tauri::command]
pub async fn get_tag_analytics(
    db: State<'_, DatabaseManager>,
    from: Option<String>,
    to: Option<String>,
    currency: Option<String>,
) -> AppResult<TagAnalyticsResponse> {
    let from_date = match from {
        Some(ref s) if !s.trim().is_empty() => Some(
            NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("from", "Expected YYYY-MM-DD"))?,
        ),
        _ => None,
    };
    let to_date = match to {
        Some(ref s) if !s.trim().is_empty() => Some(
            NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
                .map_err(|_| AppError::validation_field("to", "Expected YYYY-MM-DD"))?,
        ),
        _ => None,
    };

    db.with_reader(|conn| tags::get_tag_analytics(conn, from_date, to_date, currency.as_deref()))
}
