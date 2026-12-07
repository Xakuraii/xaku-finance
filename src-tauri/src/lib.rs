pub mod commands;
pub mod config;
pub mod database;
pub mod errors;
pub mod security;

use tauri::Manager;
use tracing_subscriber::EnvFilter;

use crate::config::paths::AppPaths;
use crate::database::connection::DatabaseManager;
use crate::security::keystore::KeyStore;

fn init_logging() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("xakufinance=info,warn"));
    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .try_init();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    init_logging();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let local_data_dir = app
                .path()
                .app_local_data_dir()
                .map_err(|e| format!("Failed to resolve app_local_data_dir: {e}"))?;
            let paths = AppPaths::from_root(local_data_dir)?;
            let keystore = KeyStore::os_default();
            let db_manager = DatabaseManager::open(paths, &keystore)?;

            tracing::info!(
                cipher_version = %db_manager.cipher_version(),
                data_dir = %db_manager.paths().root.display(),
                "XakuFinance SQLCipher database initialized"
            );

            app.manage(db_manager);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_info,
            commands::system::health_check,
            commands::system::initialize_workspace,
        ])
        .run(tauri::generate_context!())
        .expect("error while running XakuFinance desktop application");
}
