use tauri::State;

use crate::database::connection::DatabaseManager;
use crate::domain::imports::{
    self, ImportJobDto, ImportPreviewResponse, ImportRecordDto, StageImportInput,
};
use crate::errors::AppResult;

#[tauri::command]
pub async fn preview_import_file(file_path: String) -> AppResult<ImportPreviewResponse> {
    imports::preview_import_file(&file_path)
}

#[tauri::command]
pub async fn stage_import(
    db: State<'_, DatabaseManager>,
    input: StageImportInput,
) -> AppResult<ImportJobDto> {
    db.with_writer(|conn| imports::stage_import(conn, input))
}

#[tauri::command]
pub async fn list_import_jobs(db: State<'_, DatabaseManager>) -> AppResult<Vec<ImportJobDto>> {
    db.with_reader(imports::list_import_jobs)
}

#[tauri::command]
pub async fn list_import_records(
    db: State<'_, DatabaseManager>,
    job_id: String,
) -> AppResult<Vec<ImportRecordDto>> {
    db.with_reader(|conn| imports::list_import_records(conn, &job_id))
}

#[tauri::command]
pub async fn resolve_import_duplicate(
    db: State<'_, DatabaseManager>,
    job_id: String,
    candidate_id: String,
    decision: String,
) -> AppResult<ImportRecordDto> {
    db.with_writer(|conn| {
        imports::resolve_import_duplicate(conn, &job_id, &candidate_id, &decision)
    })
}

#[tauri::command]
pub async fn commit_import_job(
    db: State<'_, DatabaseManager>,
    job_id: String,
) -> AppResult<ImportJobDto> {
    db.with_writer(|conn| imports::commit_import_job(conn, &job_id))
}

#[tauri::command]
pub async fn cancel_import_job(
    db: State<'_, DatabaseManager>,
    job_id: String,
) -> AppResult<ImportJobDto> {
    db.with_writer(|conn| imports::cancel_import_job(conn, &job_id))
}
