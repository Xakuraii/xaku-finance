pub mod backup;
pub mod commands;
pub mod config;
pub mod database;
pub mod domain;
pub mod errors;
pub mod migration;
pub mod security;

use tauri::Manager;
use tracing_subscriber::EnvFilter;

use crate::config::paths::AppPaths;
use crate::database::connection::DatabaseManager;
use crate::security::applock::AppLockState;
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
            let base_data_dir = app
                .path()
                .app_local_data_dir()
                .map_err(|e| format!("Failed to resolve app_local_data_dir: {e}"))?;
            let local_data_dir = if cfg!(debug_assertions) {
                // Keep dev testing (`tauri dev` / VS Code) isolated from the installed production DB.
                let dev_name = base_data_dir
                    .file_name()
                    .map(|n| format!("{}.dev", n.to_string_lossy()))
                    .unwrap_or_else(|| "com.xakuprojects.xakufinance.dev".to_string());
                base_data_dir
                    .parent()
                    .map(|p| p.join(&dev_name))
                    .unwrap_or_else(|| base_data_dir.join("dev"))
            } else {
                base_data_dir
            };
            let paths = AppPaths::from_root(local_data_dir)?;
            let keystore = KeyStore::os_default();
            let db_manager = DatabaseManager::open(paths, &keystore)?;

            if db_manager.get_bootstrap_workspace()?.is_none() {
                db_manager.initialize_workspace(
                    "Personal Workspace".to_string(),
                    "USD".to_string(),
                    "en-US".to_string(),
                    "UTC".to_string(),
                    "dark".to_string(),
                    1,
                )?;
            }

            tracing::info!(
                cipher_version = %db_manager.cipher_version(),
                data_dir = %db_manager.paths().root.display(),
                "XakuFinance SQLCipher database initialized"
            );

            let app_lock_state = AppLockState::load(&db_manager)?;
            app.manage(app_lock_state);
            app.manage(db_manager);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_info,
            commands::system::health_check,
            commands::system::initialize_workspace,
            commands::currency::list_currencies,
            commands::currency::upsert_currency,
            commands::currency::list_exchange_rates,
            commands::currency::upsert_exchange_rate,
            commands::accounts::list_accounts,
            commands::accounts::get_account,
            commands::accounts::create_account,
            commands::accounts::update_account,
            commands::accounts::archive_account,
            commands::accounts::restore_account,
            commands::accounts::set_opening_balance,
            commands::categories::list_categories,
            commands::categories::create_category,
            commands::categories::update_category,
            commands::categories::archive_category,
            commands::tags::list_tags,
            commands::tags::create_tag,
            commands::tags::update_tag,
            commands::tags::delete_tag,
            commands::tags::get_tag_analytics,
            commands::transactions::list_transactions,
            commands::transactions::get_transaction,
            commands::transactions::create_transaction,
            commands::transactions::update_transaction,
            commands::transactions::archive_transaction,
            commands::transactions::restore_transaction,
            commands::transactions::get_transaction_audit,
            commands::transactions::reconcile_ledger,
            commands::transfers::list_transfers,
            commands::transfers::get_transfer,
            commands::transfers::create_transfer,
            commands::transfers::archive_transfer,
            commands::budgets::list_financial_periods,
            commands::budgets::create_financial_period,
            commands::budgets::list_budgets,
            commands::budgets::create_budget,
            commands::budgets::update_budget,
            commands::budgets::archive_budget,
            commands::budgets::list_budget_periods,
            commands::budgets::close_budget_period,
            commands::budgets::get_budget_overview,
            commands::savings::list_savings_goals,
            commands::savings::create_savings_goal,
            commands::savings::update_savings_goal,
            commands::savings::archive_savings_goal,
            commands::savings::restore_savings_goal,
            commands::savings::list_savings_contributions,
            commands::savings::record_savings_contribution,
            commands::savings::get_savings_projection,
            commands::debts::list_liabilities,
            commands::debts::create_liability,
            commands::debts::update_liability,
            commands::debts::archive_liability,
            commands::debts::restore_liability,
            commands::debts::list_debt_repayments,
            commands::debts::record_debt_repayment,
            commands::debts::list_debt_interest,
            commands::debts::record_accrued_interest,
            commands::debts::get_debt_projection,
            commands::analytics::list_recurring_obligations,
            commands::analytics::create_recurring_obligation,
            commands::analytics::update_recurring_obligation,
            commands::analytics::delete_recurring_obligation,
            commands::analytics::get_net_worth,
            commands::analytics::get_net_worth_history,
            commands::analytics::get_safe_to_spend,
            commands::analytics::get_daily_allowance,
            commands::analytics::get_emergency_fund_status,
            commands::analytics::update_emergency_fund_config,
            commands::analytics::get_emergency_fund_projection,
            commands::reports::get_income_report,
            commands::reports::get_expense_report,
            commands::reports::get_category_report,
            commands::reports::get_cash_flow_report,
            commands::reports::get_trends_report,
            commands::reports::get_budget_report,
            commands::reports::get_savings_report,
            commands::reports::get_debt_report,
            commands::insights::get_insights,
            commands::dashboard::get_dashboard,
            commands::dashboard::get_dashboard_layout,
            commands::dashboard::save_dashboard_layout,
            commands::dashboard::reset_dashboard_layout,
            commands::notifications::list_notifications,
            commands::notifications::get_unread_count,
            commands::notifications::mark_notification_read,
            commands::notifications::mark_all_notifications_read,
            commands::notifications::get_notification_preferences,
            commands::notifications::update_notification_preferences,
            commands::notifications::evaluate_notifications,
            commands::settings::get_workspace_settings,
            commands::settings::update_workspace_settings,
            commands::settings::get_workspace_summary,
            commands::settings::get_storage_diagnostics,
            commands::settings::reset_local_data,
            commands::settings::get_app_lock_status,
            commands::settings::set_app_lock,
            commands::settings::unlock_app,
            commands::settings::lock_app_now,
            commands::settings::disable_app_lock,
            commands::imports::preview_import_file,
            commands::imports::stage_import,
            commands::imports::list_import_jobs,
            commands::imports::list_import_records,
            commands::imports::resolve_import_duplicate,
            commands::imports::commit_import_job,
            commands::imports::cancel_import_job,
            commands::exports::export_data,
            commands::exports::list_exports,
            commands::migration::preview_legacy_migration,
            commands::migration::execute_legacy_migration,
            commands::backup::create_backup,
            commands::backup::verify_backup,
            commands::backup::restore_backup,
            commands::backup::list_backups,
            commands::backup::delete_backup,
            commands::backup::get_backup_settings,
            commands::backup::update_backup_settings,
            commands::backup::run_scheduled_backup_if_due,
        ])
        .build(tauri::generate_context!())
        .expect("error while building XakuFinance desktop application")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Some(db) = app_handle.try_state::<DatabaseManager>() {
                    let should_backup = db
                        .with_reader(|conn| {
                            crate::backup::service::get_backup_settings(conn)
                                .map(|s| s.backup_on_exit)
                        })
                        .unwrap_or(false);
                    if should_backup {
                        if let Err(err) =
                            crate::backup::service::create_backup(&db, None, None, "exit")
                        {
                            tracing::warn!(error = %err, "Exit safety backup failed");
                        }
                    }
                }
            }
        });
}
