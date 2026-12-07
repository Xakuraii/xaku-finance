use tauri::{AppHandle, State};
use tauri_plugin_notification::NotificationExt;

use crate::database::connection::DatabaseManager;
use crate::domain::notifications::{
    self, EvaluateNotificationsResult, ListNotificationsParams, NotificationItem,
    NotificationPreferenceItem, UpdateNotificationPreferenceInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_notifications(
    db: State<'_, DatabaseManager>,
    params: Option<ListNotificationsParams>,
) -> AppResult<Vec<NotificationItem>> {
    let p = params.unwrap_or_default();
    db.with_reader(|conn| notifications::list_notifications(conn, &p))
}

#[tauri::command]
pub async fn get_unread_count(db: State<'_, DatabaseManager>) -> AppResult<usize> {
    db.with_reader(notifications::get_unread_count)
}

#[tauri::command]
pub async fn mark_notification_read(
    db: State<'_, DatabaseManager>,
    notification_id: String,
) -> AppResult<bool> {
    db.with_writer(|conn| notifications::mark_notification_read(conn, &notification_id))
}

#[tauri::command]
pub async fn mark_all_notifications_read(db: State<'_, DatabaseManager>) -> AppResult<usize> {
    db.with_writer(notifications::mark_all_notifications_read)
}

#[tauri::command]
pub async fn get_notification_preferences(
    db: State<'_, DatabaseManager>,
) -> AppResult<Vec<NotificationPreferenceItem>> {
    db.with_reader(notifications::get_notification_preferences)
}

#[tauri::command]
pub async fn update_notification_preferences(
    db: State<'_, DatabaseManager>,
    preferences: Vec<UpdateNotificationPreferenceInput>,
) -> AppResult<Vec<NotificationPreferenceItem>> {
    db.with_writer(|conn| notifications::update_notification_preferences(conn, preferences))
}

#[tauri::command]
pub async fn evaluate_notifications(
    app: AppHandle,
    db: State<'_, DatabaseManager>,
) -> AppResult<EvaluateNotificationsResult> {
    let result = db.with_writer(notifications::evaluate_notifications)?;
    for item in &result.desktop_push_candidates {
        if let Err(err) = app
            .notification()
            .builder()
            .title(&item.title)
            .body(&item.body)
            .show()
        {
            tracing::warn!(notification_id = %item.id, error = %err, "Failed to dispatch native OS notification");
        }
    }
    Ok(result)
}
