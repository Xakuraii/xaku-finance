use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::categories::{self, CategoryRecord, CreateCategoryInput, UpdateCategoryInput};
use crate::errors::AppResult;

#[tauri::command]
pub async fn list_categories(
    db: State<'_, DatabaseManager>,
    include_archived: Option<bool>,
    kind: Option<String>,
) -> AppResult<Vec<CategoryRecord>> {
    let inc = include_archived.unwrap_or(false);
    db.with_reader(|conn| categories::list_categories(conn, inc, kind.as_deref()))
}

#[tauri::command]
pub async fn create_category(
    db: State<'_, DatabaseManager>,
    input: CreateCategoryInput,
) -> AppResult<CategoryRecord> {
    db.with_writer(|conn| categories::create_category(conn, input))
}

#[tauri::command]
pub async fn update_category(
    db: State<'_, DatabaseManager>,
    category_id: String,
    input: UpdateCategoryInput,
) -> AppResult<CategoryRecord> {
    db.with_writer(|conn| categories::update_category(conn, &category_id, input))
}

#[tauri::command]
pub async fn archive_category(
    db: State<'_, DatabaseManager>,
    category_id: String,
    reassign_to_category_id: Option<String>,
) -> AppResult<CategoryRecord> {
    db.with_writer(|conn| {
        categories::archive_category(conn, &category_id, reassign_to_category_id.as_deref())
    })
}
