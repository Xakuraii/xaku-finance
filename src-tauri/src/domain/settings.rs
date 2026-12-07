use std::path::Path;

use chrono::{NaiveDate, Utc};
use chrono_tz::Tz;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::database::migrations::current_schema_version;
use crate::domain::currency::get_currency_minor_unit;
use crate::domain::ledger::reconcile_ledger;
use crate::errors::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceContext {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub reporting_currency: String,
    pub locale: String,
    pub timezone: String,
    pub theme: String,
    pub week_start: i64,
    pub ledger_seq: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceSettingsData {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub reporting_currency: String,
    pub locale: String,
    pub timezone: String,
    pub theme: String,
    pub week_start: i64,
    pub ledger_seq: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateWorkspaceSettingsInput {
    pub name: Option<String>,
    pub display_name: Option<String>,
    pub reporting_currency: Option<String>,
    pub locale: Option<String>,
    pub timezone: Option<String>,
    pub theme: Option<String>,
    pub week_start: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceSummaryData {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub reporting_currency: String,
    pub timezone: String,
    pub week_start: i64,
    pub ledger_seq: i64,
    pub accounts_count: usize,
    pub transactions_count: usize,
    pub budgets_count: usize,
    pub savings_goals_count: usize,
    pub debts_count: usize,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StorageDiagnostics {
    pub db_path: String,
    pub db_size_bytes: u64,
    pub wal_size_bytes: u64,
    pub backup_dir: String,
    pub cipher_version: String,
    pub schema_version: i64,
    pub ledger_balanced: bool,
    pub checked_entries: usize,
    pub checked_postings: usize,
    pub drift_details: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ResetLocalDataResult {
    pub reset: bool,
    pub cleared_tables: usize,
}

pub fn get_workspace_context(conn: &Connection) -> AppResult<WorkspaceContext> {
    conn.query_row(
        "SELECT id, name, display_name, reporting_currency_code, locale, timezone, theme, week_start, ledger_seq, created_at, updated_at
         FROM workspace LIMIT 1;",
        [],
        |r| {
            Ok(WorkspaceContext {
                id: r.get(0)?,
                name: r.get(1)?,
                display_name: r.get(2)?,
                reporting_currency: r.get(3)?,
                locale: r.get(4)?,
                timezone: r.get(5)?,
                theme: r.get(6)?,
                week_start: r.get(7)?,
                ledger_seq: r.get(8)?,
                created_at: r.get(9)?,
                updated_at: r.get(10)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::Conflict("Workspace has not been initialized yet".into()))
}

pub fn today_in_timezone(timezone: &str) -> AppResult<NaiveDate> {
    let tz: Tz = timezone
        .parse()
        .map_err(|_| AppError::validation(format!("Invalid IANA timezone: {timezone}")))?;
    Ok(Utc::now().with_timezone(&tz).date_naive())
}

pub fn get_currency_symbol(conn: &Connection, code: &str) -> AppResult<String> {
    conn.query_row(
        "SELECT symbol FROM ref_currency WHERE code = ?1;",
        params![code],
        |r| r.get(0),
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("Currency '{code}' not found")))
}

pub fn get_workspace_settings(conn: &Connection) -> AppResult<WorkspaceSettingsData> {
    let ctx = get_workspace_context(conn)?;
    Ok(WorkspaceSettingsData {
        id: ctx.id,
        name: ctx.name,
        display_name: ctx.display_name,
        reporting_currency: ctx.reporting_currency,
        locale: ctx.locale,
        timezone: ctx.timezone,
        theme: ctx.theme,
        week_start: ctx.week_start,
        ledger_seq: ctx.ledger_seq,
        created_at: ctx.created_at,
        updated_at: ctx.updated_at,
    })
}

pub fn update_workspace_settings(
    conn: &mut Connection,
    input: UpdateWorkspaceSettingsInput,
) -> AppResult<WorkspaceSettingsData> {
    let current = get_workspace_context(conn)?;

    let name = match input.name {
        Some(n) => {
            let trimmed = n.trim();
            if trimmed.is_empty() {
                return Err(AppError::validation_field(
                    "name",
                    "Workspace name cannot be empty",
                ));
            }
            trimmed.to_string()
        }
        None => current.name,
    };

    let display_name = match input.display_name {
        Some(d) => {
            let trimmed = d.trim();
            if trimmed.is_empty() {
                return Err(AppError::validation_field(
                    "display_name",
                    "Display name cannot be empty",
                ));
            }
            trimmed.to_string()
        }
        None => current.display_name,
    };

    let reporting_currency = match input.reporting_currency {
        Some(code) => {
            let clean = code.trim().to_ascii_uppercase();
            let _ = get_currency_minor_unit(conn, &clean)?;
            let active: bool = conn.query_row(
                "SELECT is_active FROM ref_currency WHERE code = ?1;",
                params![clean],
                |r| Ok(r.get::<_, i64>(0)? != 0),
            )?;
            if !active {
                return Err(AppError::validation_field(
                    "reporting_currency",
                    format!("Currency '{clean}' is not active"),
                ));
            }
            clean
        }
        None => current.reporting_currency,
    };

    let locale = match input.locale {
        Some(l) => {
            let trimmed = l.trim();
            if trimmed.is_empty() {
                return Err(AppError::validation_field(
                    "locale",
                    "Locale cannot be empty",
                ));
            }
            trimmed.to_string()
        }
        None => current.locale,
    };

    let timezone = match input.timezone {
        Some(tz) => {
            let trimmed = tz.trim();
            trimmed.parse::<Tz>().map_err(|_| {
                AppError::validation_field("timezone", format!("Invalid IANA timezone '{trimmed}'"))
            })?;
            trimmed.to_string()
        }
        None => current.timezone,
    };

    let theme = match input.theme {
        Some(t) => {
            if !matches!(t.as_str(), "light" | "dark" | "system") {
                return Err(AppError::validation_field(
                    "theme",
                    "Theme must be 'light', 'dark', or 'system'",
                ));
            }
            t
        }
        None => current.theme,
    };

    let week_start = match input.week_start {
        Some(ws) => {
            if !(1..=7).contains(&ws) {
                return Err(AppError::validation_field(
                    "week_start",
                    "week_start must be between 1 and 7",
                ));
            }
            ws
        }
        None => current.week_start,
    };

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE workspace
         SET name = ?1, display_name = ?2, reporting_currency_code = ?3,
             locale = ?4, timezone = ?5, theme = ?6, week_start = ?7, updated_at = ?8
         WHERE id = ?9;",
        params![
            name,
            display_name,
            reporting_currency,
            locale,
            timezone,
            theme,
            week_start,
            now,
            current.id
        ],
    )?;

    get_workspace_settings(conn)
}

pub fn get_workspace_summary(conn: &Connection) -> AppResult<WorkspaceSummaryData> {
    let ctx = get_workspace_context(conn)?;
    let accounts_count = conn.query_row(
        "SELECT COUNT(*) FROM account WHERE is_archived = 0;",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;
    let transactions_count = conn.query_row(
        "SELECT COUNT(*) FROM txn_transaction WHERE is_archived = 0;",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;
    let budgets_count = conn.query_row(
        "SELECT COUNT(*) FROM budget WHERE is_archived = 0;",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;
    let savings_goals_count = conn.query_row(
        "SELECT COUNT(*) FROM savings_goal WHERE is_archived = 0;",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;
    let debts_count = conn.query_row(
        "SELECT COUNT(*) FROM liability WHERE is_archived = 0;",
        [],
        |r| r.get::<_, i64>(0),
    )? as usize;

    Ok(WorkspaceSummaryData {
        id: ctx.id,
        name: ctx.name,
        display_name: ctx.display_name,
        reporting_currency: ctx.reporting_currency,
        timezone: ctx.timezone,
        week_start: ctx.week_start,
        ledger_seq: ctx.ledger_seq,
        accounts_count,
        transactions_count,
        budgets_count,
        savings_goals_count,
        debts_count,
        created_at: ctx.created_at,
    })
}

pub fn get_storage_diagnostics(
    conn: &Connection,
    db_path: &Path,
    backup_dir: &Path,
    cipher_version: &str,
) -> AppResult<StorageDiagnostics> {
    let db_size_bytes = std::fs::metadata(db_path).map(|m| m.len()).unwrap_or(0);
    let wal_path = format!("{}-wal", db_path.display());
    let wal_size_bytes = std::fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);
    let schema_version = current_schema_version(conn)?;
    let recon = reconcile_ledger(conn)?;

    Ok(StorageDiagnostics {
        db_path: db_path.display().to_string(),
        db_size_bytes,
        wal_size_bytes,
        backup_dir: backup_dir.display().to_string(),
        cipher_version: cipher_version.to_string(),
        schema_version,
        ledger_balanced: recon.balanced,
        checked_entries: recon.checked_entries,
        checked_postings: recon.checked_postings,
        drift_details: recon.drift_details,
    })
}

/// Completely reset all local user data while keeping schema migrations, `ref_currency`, and
/// immutability triggers intact (fixes 0.1.0 Defect #19 where immutability triggers blocked reset).
pub fn reset_local_data(
    conn: &mut Connection,
    confirm_phrase: &str,
) -> AppResult<ResetLocalDataResult> {
    if confirm_phrase.trim() != "RESET" {
        return Err(AppError::validation_field(
            "confirm",
            "Confirmation phrase must be exact 'RESET'",
        ));
    }

    // Must disable foreign_keys outside of a transaction in SQLite.
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;

    let wipe_result: AppResult<usize> = (|| {
        let tx = conn.transaction()?;

        // Temporarily drop BEFORE DELETE immutability triggers to permit full local wipe.
        tx.execute_batch(
            "DROP TRIGGER IF EXISTS trg_reject_posted_je_delete;
             DROP TRIGGER IF EXISTS trg_reject_posting_delete;
             DROP TRIGGER IF EXISTS trg_reject_audit_delete;",
        )?;

        let tables = [
            "duplicate_candidate",
            "import_record",
            "import_job",
            "export_job",
            "backup_record",
            "restore_record",
            "notification_delivery",
            "notification",
            "notification_preference",
            "recurring_obligation",
            "net_worth_snapshot",
            "emergency_fund_config",
            "debt_interest_record",
            "debt_repayment",
            "liability",
            "savings_allocation",
            "savings_contribution",
            "savings_goal",
            "budget_rollover",
            "budget_period",
            "budget",
            "financial_period",
            "transfer",
            "opening_balance",
            "txn_transaction_audit",
            "txn_transaction_tag",
            "txn_transaction_split",
            "txn_transaction",
            "posting",
            "journal_entry",
            "ledger_account",
            "tag",
            "category",
            "account",
            "exchange_rate",
            "app_settings",
            "dashboard_layout",
            "workspace",
        ];

        for table in tables {
            tx.execute(&format!("DELETE FROM {table};"), [])?;
        }

        // Re-create exact BEFORE DELETE immutability triggers before committing.
        tx.execute_batch(
            "CREATE TRIGGER IF NOT EXISTS trg_reject_posted_je_delete
             BEFORE DELETE ON journal_entry
             FOR EACH ROW
             WHEN OLD.status IN ('posted', 'reversed')
             BEGIN
                 SELECT RAISE(ABORT, 'Posted or reversed journal entries cannot be deleted');
             END;

             CREATE TRIGGER IF NOT EXISTS trg_reject_posting_delete
             BEFORE DELETE ON posting
             FOR EACH ROW
             BEGIN
                 SELECT RAISE(ABORT, 'Postings are append-only and cannot be deleted');
             END;

             CREATE TRIGGER IF NOT EXISTS trg_reject_audit_delete
             BEFORE DELETE ON txn_transaction_audit
             FOR EACH ROW
             BEGIN
                 SELECT RAISE(ABORT, 'Transaction audit logs are append-only and cannot be deleted');
             END;",
        )?;

        tx.commit()?;
        Ok(tables.len())
    })();

    // Always restore foreign key enforcement.
    let fk_res = conn.execute_batch("PRAGMA foreign_keys = ON;");
    let cleared_tables = wipe_result?;
    fk_res?;

    let fk_violations: i64 = conn.query_row(
        "SELECT COUNT(*) FROM (SELECT * FROM pragma_foreign_key_check);",
        [],
        |r| r.get(0),
    )?;
    if fk_violations > 0 {
        return Err(AppError::Database(format!(
            "Foreign key violations detected after reset: {fk_violations}"
        )));
    }

    Ok(ResetLocalDataResult {
        reset: true,
        cleared_tables,
    })
}
