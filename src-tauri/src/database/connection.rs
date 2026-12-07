use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::config::paths::AppPaths;
use crate::database::migrations;
use crate::domain::ledger::ensure_system_ledger_accounts;
use crate::errors::{AppError, AppResult};
use crate::security::keystore::KeyStore;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceBootstrap {
    pub workspace_id: String,
    pub display_name: String,
    pub reporting_currency: String,
    pub locale: String,
    pub timezone: String,
    pub theme: String,
    pub week_start: i64,
    pub ledger_seq: i64,
    pub initialized_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthReport {
    pub ok: bool,
    pub cipher_version: String,
    pub schema_version: i64,
    pub integrity_ok: bool,
    pub foreign_keys_ok: bool,
    pub journal_mode: String,
    pub synchronous: i64,
}

/// Coordinates serialized writes and verified SQLCipher connections for the local database.
pub struct DatabaseManager {
    paths: AppPaths,
    key_hex: String,
    writer: Mutex<Option<Connection>>,
    reader: Mutex<Option<Connection>>,
    cipher_version: String,
}

impl DatabaseManager {
    /// Open (or create) the encrypted SQLCipher database, verify PRAGMAs, and apply migrations.
    pub fn open(paths: AppPaths, keystore: &KeyStore) -> AppResult<Self> {
        let key_hex = keystore.get_or_create_db_key()?;
        KeyStore::validate_hex_key(&key_hex)?;

        let mut conn = Self::open_configured_connection(&paths.db_path, &key_hex, false)?;
        let cipher_version = Self::verify_cipher_active(&conn)?;
        Self::verify_quick_check(&conn)?;
        migrations::run_migrations(&mut conn)?;

        Ok(Self {
            paths,
            key_hex,
            writer: Mutex::new(Some(conn)),
            reader: Mutex::new(None),
            cipher_version,
        })
    }

    /// Open a raw SQLCipher connection at `path`, apply key & durability PRAGMAs.
    pub fn open_configured_connection(
        path: &Path,
        key_hex: &str,
        read_only: bool,
    ) -> AppResult<Connection> {
        KeyStore::validate_hex_key(key_hex)?;

        let flags = if read_only {
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX
        } else {
            OpenFlags::SQLITE_OPEN_READ_WRITE
                | OpenFlags::SQLITE_OPEN_CREATE
                | OpenFlags::SQLITE_OPEN_NO_MUTEX
        };

        let conn = Connection::open_with_flags(path, flags).map_err(|e| {
            AppError::Database(format!(
                "Failed to open database at {}: {e}",
                path.display()
            ))
        })?;

        let key_pragma = format!("PRAGMA key = \"x'{key_hex}'\";");
        conn.execute_batch(&key_pragma)
            .map_err(|e| AppError::Encryption(format!("Failed to apply SQLCipher key: {e}")))?;

        let cipher_ver: String = conn
            .query_row("PRAGMA cipher_version;", [], |row| row.get(0))
            .unwrap_or_default();
        if cipher_ver.trim().is_empty() {
            return Err(AppError::Encryption(
                "SQLCipher runtime is unavailable; refusing unencrypted SQLite fallback"
                    .to_string(),
            ));
        }

        conn.execute_batch(
            "PRAGMA cipher_compatibility = 4;
             PRAGMA busy_timeout = 5000;
             PRAGMA foreign_keys = ON;
             PRAGMA cache_size = -131072;
             PRAGMA temp_store = MEMORY;",
        )
        .map_err(|e| AppError::Encryption(format!("Failed to configure database PRAGMAs: {e}")))?;

        if read_only {
            conn.execute_batch("PRAGMA query_only = ON;")?;
        } else {
            conn.execute_batch(
                "PRAGMA journal_mode = WAL;
                 PRAGMA synchronous = FULL;",
            )?;
        }

        let _count: i64 = conn
            .query_row("SELECT count(*) FROM sqlite_master;", [], |row| row.get(0))
            .map_err(|e| {
                AppError::Encryption(format!(
                    "Database decryption or schema read failed (wrong key or corrupt file): {e}"
                ))
            })?;

        Ok(conn)
    }

    fn verify_cipher_active(conn: &Connection) -> AppResult<String> {
        let ver: String = conn
            .query_row("PRAGMA cipher_version;", [], |row| row.get(0))
            .unwrap_or_default();
        if ver.trim().is_empty() {
            return Err(AppError::Encryption(
                "PRAGMA cipher_version returned empty; SQLCipher is not active".to_string(),
            ));
        }
        Ok(ver)
    }

    fn verify_quick_check(conn: &Connection) -> AppResult<()> {
        let result: String = conn.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
        if result != "ok" {
            return Err(AppError::Database(format!(
                "Database startup quick_check failed: {result}"
            )));
        }
        Ok(())
    }

    pub fn paths(&self) -> &AppPaths {
        &self.paths
    }

    pub fn cipher_version(&self) -> &str {
        &self.cipher_version
    }

    pub(crate) fn key_hex(&self) -> &str {
        &self.key_hex
    }

    pub fn schema_version(&self) -> AppResult<i64> {
        self.with_writer(|conn| migrations::current_schema_version(conn))
    }

    /// Execute a closure against the serialized write connection.
    pub fn with_writer<F, T>(&self, f: F) -> AppResult<T>
    where
        F: FnOnce(&mut Connection) -> AppResult<T>,
    {
        let mut guard = self
            .writer
            .lock()
            .map_err(|_| AppError::Internal("Database writer mutex poisoned".to_string()))?;
        let conn = guard.as_mut().ok_or_else(|| {
            AppError::Database("Database connection is currently closed".to_string())
        })?;
        f(conn)
    }

    /// Open a short-lived read-only connection for concurrent read queries.
    pub fn open_read_connection(&self) -> AppResult<Connection> {
        Self::open_configured_connection(&self.paths.db_path, &self.key_hex, true)
    }

    /// Execute a read-only query closure on the cached persistent read connection.
    pub fn with_reader<F, T>(&self, f: F) -> AppResult<T>
    where
        F: FnOnce(&Connection) -> AppResult<T>,
    {
        let mut guard = self
            .reader
            .lock()
            .map_err(|_| AppError::Internal("Database reader mutex poisoned".to_string()))?;
        if guard.is_none() {
            *guard = Some(self.open_read_connection()?);
        }
        let conn = guard.as_ref().ok_or_else(|| {
            AppError::Database("Database read connection is unavailable".to_string())
        })?;
        f(conn)
    }

    pub fn health_check(&self) -> AppResult<HealthReport> {
        self.with_writer(|conn| {
            let cipher_version: String =
                conn.query_row("PRAGMA cipher_version;", [], |row| row.get(0))?;
            let schema_version = migrations::current_schema_version(conn)?;
            let quick_check: String =
                conn.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
            let fk: i64 = conn.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
            let journal_mode: String =
                conn.query_row("PRAGMA journal_mode;", [], |row| row.get(0))?;
            let synchronous: i64 = conn.query_row("PRAGMA synchronous;", [], |row| row.get(0))?;

            let integrity_ok = quick_check == "ok";
            let foreign_keys_ok = fk == 1;
            let ok = !cipher_version.trim().is_empty()
                && schema_version >= 1
                && integrity_ok
                && foreign_keys_ok
                && journal_mode.eq_ignore_ascii_case("wal")
                && synchronous == 2;

            Ok(HealthReport {
                ok,
                cipher_version,
                schema_version,
                integrity_ok,
                foreign_keys_ok,
                journal_mode,
                synchronous,
            })
        })
    }

    pub fn get_bootstrap_workspace(&self) -> AppResult<Option<WorkspaceBootstrap>> {
        self.with_writer(|conn| {
            let row = conn
                .query_row(
                    "SELECT id, display_name, reporting_currency_code, locale, timezone, theme, week_start, ledger_seq, created_at
                     FROM workspace LIMIT 1;",
                    [],
                    |r| {
                        Ok(WorkspaceBootstrap {
                            workspace_id: r.get(0)?,
                            display_name: r.get(1)?,
                            reporting_currency: r.get(2)?,
                            locale: r.get(3)?,
                            timezone: r.get(4)?,
                            theme: r.get(5)?,
                            week_start: r.get(6)?,
                            ledger_seq: r.get(7)?,
                            initialized_at: r.get(8)?,
                        })
                    },
                )
                .optional()?;
            Ok(row)
        })
    }

    pub fn initialize_workspace(
        &self,
        display_name: String,
        reporting_currency: String,
        locale: String,
        timezone: String,
        theme: String,
        week_start: i64,
    ) -> AppResult<WorkspaceBootstrap> {
        let clean_name = display_name.trim();
        let final_name = if clean_name.is_empty() {
            "Personal Workspace".to_string()
        } else {
            clean_name.to_string()
        };

        let currency = reporting_currency.trim().to_ascii_uppercase();
        if currency.len() != 3 || !currency.chars().all(|c| c.is_ascii_uppercase()) {
            return Err(AppError::validation_field(
                "reporting_currency",
                "Reporting currency must be a 3-letter ISO code",
            ));
        }

        if !matches!(theme.as_str(), "light" | "dark" | "system") {
            return Err(AppError::validation_field(
                "theme",
                "Theme must be light, dark, or system",
            ));
        }

        if !(1..=7).contains(&week_start) {
            return Err(AppError::validation_field(
                "week_start",
                "Week start must be between 1 and 7",
            ));
        }

        timezone.parse::<chrono_tz::Tz>().map_err(|_| {
            AppError::validation_field("timezone", format!("Invalid IANA timezone: {timezone}"))
        })?;

        let now = Utc::now().to_rfc3339();

        self.with_writer(|conn| {
            let tx = conn.transaction()?;

            let currency_exists: bool = tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM ref_currency WHERE code = ?1 AND is_active = 1);",
                    params![currency],
                    |r| r.get(0),
                )?;
            if !currency_exists {
                return Err(AppError::validation_field(
                    "reporting_currency",
                    format!("Unsupported currency '{currency}'"),
                ));
            }

            let existing_id: Option<String> = tx
                .query_row("SELECT id FROM workspace LIMIT 1;", [], |r| r.get(0))
                .optional()?;

            if let Some(ws_id) = existing_id {
                tx.execute(
                    "UPDATE workspace
                     SET name = ?1, display_name = ?1, reporting_currency_code = ?2,
                         locale = ?3, timezone = ?4, theme = ?5, week_start = ?6, updated_at = ?7
                     WHERE id = ?8;",
                    params![
                        final_name,
                        currency,
                        locale,
                        timezone,
                        theme,
                        week_start,
                        now,
                        ws_id
                    ],
                )?;
            } else {
                let ws_id = uuid::Uuid::new_v4().to_string();
                tx.execute(
                    "INSERT INTO workspace
                        (id, name, display_name, reporting_currency_code, locale, timezone, theme, week_start, ledger_seq, created_at, updated_at)
                     VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?8);",
                    params![ws_id, final_name, currency, locale, timezone, theme, week_start, now],
                )?;
            }

            // Seed default dashboard layout if absent.
            let layout_exists: bool = tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM dashboard_layout);",
                [],
                |r| r.get(0),
            )?;
            if !layout_exists {
                let default_widgets = serde_json::json!([
                    {"key": "total_balance", "title": "Account Balances", "enabled": true},
                    {"key": "net_worth", "title": "Net Worth", "enabled": true},
                    {"key": "safe_to_spend", "title": "Safe-to-Spend", "enabled": true},
                    {"key": "daily_allowance", "title": "Daily Allowance", "enabled": true},
                    {"key": "cash_flow", "title": "Cash Flow", "enabled": true},
                    {"key": "budget_overview", "title": "Budget Health", "enabled": true},
                    {"key": "savings_progress", "title": "Savings Goals", "enabled": true},
                    {"key": "recent_transactions", "title": "Recent Transactions", "enabled": true},
                    {"key": "spending_by_category", "title": "Category Spending", "enabled": true}
                ]);
                tx.execute(
                    "INSERT INTO dashboard_layout (id, widgets, version, updated_at) VALUES (?1, ?2, 1, ?3);",
                    params![uuid::Uuid::new_v4().to_string(), default_widgets.to_string(), now],
                )?;
            }

            // Seed default system categories idempotently.
            let default_categories = [
                ("Salary", "income", "briefcase", "#10b981", 10),
                ("Freelance", "income", "laptop", "#38bdf8", 20),
                ("Investment Income", "income", "trending-up", "#f0b90b", 30),
                ("Other Income", "income", "plus-circle", "#6b7280", 90),
                ("Housing", "expense", "home", "#f59e0b", 10),
                ("Groceries", "expense", "shopping-cart", "#10b981", 20),
                ("Dining", "expense", "utensils", "#f43f5e", 30),
                ("Utilities", "expense", "zap", "#38bdf8", 40),
                ("Transport", "expense", "car", "#8b5cf6", 50),
                ("Healthcare", "expense", "heart-pulse", "#ec4899", 60),
                ("Entertainment", "expense", "film", "#a855f7", 70),
                ("Transfer Fees", "expense", "arrow-left-right", "#64748b", 80),
                ("FX Conversion Fees", "expense", "coins", "#d97706", 85),
                ("Interest", "expense", "percent", "#e11d48", 86),
                ("Bank Fees", "expense", "landmark", "#475569", 87),
                ("Other Expense", "expense", "circle-ellipsis", "#6b7280", 90),
            ];
            for (name, kind, icon, color, sort_order) in default_categories {
                tx.execute(
                    "INSERT OR IGNORE INTO category
                        (id, name, kind, parent_id, icon, color, is_system, sort_order, is_archived, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, NULL, ?4, ?5, 1, ?6, 0, NULL, ?7, ?7);",
                    params![
                        uuid::Uuid::new_v4().to_string(),
                        name,
                        kind,
                        icon,
                        color,
                        sort_order,
                        now
                    ],
                )?;
            }

            // Seed default notification preferences idempotently.
            let notif_categories = [
                ("security", 1, 1, 1),
                ("budget", 1, 1, 0),
                ("bill", 1, 1, 0),
                ("savings", 1, 1, 0),
                ("report", 1, 0, 0),
                ("system", 1, 0, 0),
            ];
            for (cat, in_app, desktop_push, locked) in notif_categories {
                tx.execute(
                    "INSERT OR IGNORE INTO notification_preference
                        (id, category, in_app, desktop_push, threshold_percent, quiet_hours_start, quiet_hours_end, digest, locked, updated_at)
                     VALUES (?1, ?2, ?3, ?4, NULL, NULL, NULL, 'immediate', ?5, ?6);",
                    params![
                        uuid::Uuid::new_v4().to_string(),
                        cat,
                        in_app,
                        desktop_push,
                        locked,
                        now
                    ],
                )?;
            }

            // Provision system ledger accounts for all active currencies.
            let active_currencies: Vec<String> = {
                let mut stmt = tx.prepare("SELECT code FROM ref_currency WHERE is_active = 1;")?;
                let rows = stmt
                    .query_map([], |r| r.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                rows
            };
            for code in active_currencies {
                ensure_system_ledger_accounts(&tx, &code)?;
            }

            tx.commit()?;
            Ok(())
        })?;

        self.get_bootstrap_workspace()?
            .ok_or_else(|| AppError::Internal("Failed to read initialized workspace".to_string()))
    }

    /// Close writer and cached reader connections cleanly (used prior to atomic database file replacement).
    pub fn close_for_swap(&self) -> AppResult<()> {
        let mut writer_guard = self
            .writer
            .lock()
            .map_err(|_| AppError::Internal("Database writer mutex poisoned".to_string()))?;
        let mut reader_guard = self
            .reader
            .lock()
            .map_err(|_| AppError::Internal("Database reader mutex poisoned".to_string()))?;
        drop(reader_guard.take());
        if let Some(conn) = writer_guard.take() {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
            drop(conn);
        }
        Ok(())
    }

    /// Replace the active encrypted SQLite database atomically with `staged_db_path`,
    /// preserving a pre-swap recovery copy and automatically rolling back on any failure.
    pub fn replace_database_atomically(
        &self,
        staged_db_path: &Path,
        recovery_prefix: &str,
    ) -> AppResult<Option<PathBuf>> {
        if !staged_db_path.exists() {
            return Err(AppError::NotFound(format!(
                "Staged database file not found at {}",
                staged_db_path.display()
            )));
        }

        let mut guard = self
            .writer
            .lock()
            .map_err(|_| AppError::Internal("Database writer mutex poisoned".to_string()))?;
        let mut reader_guard = self
            .reader
            .lock()
            .map_err(|_| AppError::Internal("Database reader mutex poisoned".to_string()))?;

        drop(reader_guard.take());
        if let Some(conn) = guard.take() {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
            drop(conn);
        }

        let db_path = &self.paths.db_path;
        let wal_path = sidecar_path(db_path, "-wal");
        let shm_path = sidecar_path(db_path, "-shm");
        let rollback_path = sidecar_path(db_path, ".rollback");

        let recovery_path = if db_path.exists() {
            let ts = Utc::now().format("%Y%m%d_%H%M%S_%3f");
            let safe_prefix: String = recovery_prefix
                .chars()
                .map(|c| {
                    if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                        c
                    } else {
                        '_'
                    }
                })
                .collect();
            let rec_path = self
                .paths
                .recovery_backups_dir
                .join(format!("{safe_prefix}_{ts}.db"));
            fs::copy(db_path, &rec_path)?;
            Some(rec_path)
        } else {
            None
        };

        remove_if_exists(&wal_path)?;
        remove_if_exists(&shm_path)?;
        remove_if_exists(&rollback_path)?;

        let had_existing = if db_path.exists() {
            fs::rename(db_path, &rollback_path)?;
            true
        } else {
            false
        };

        let swap_attempt = (|| -> AppResult<Connection> {
            fs::copy(staged_db_path, db_path)?;
            let mut new_conn = Self::open_configured_connection(db_path, &self.key_hex, false)?;
            Self::verify_cipher_active(&new_conn)?;
            Self::verify_quick_check(&new_conn)?;
            migrations::run_migrations(&mut new_conn)?;
            Ok(new_conn)
        })();

        match swap_attempt {
            Ok(new_conn) => {
                let _ = remove_if_exists(&rollback_path);
                *guard = Some(new_conn);
                Ok(recovery_path)
            }
            Err(err) => {
                let _ = remove_if_exists(db_path);
                let _ = remove_if_exists(&wal_path);
                let _ = remove_if_exists(&shm_path);
                if had_existing && rollback_path.exists() {
                    let _ = fs::rename(&rollback_path, db_path);
                    if let Ok(orig_conn) =
                        Self::open_configured_connection(db_path, &self.key_hex, false)
                    {
                        *guard = Some(orig_conn);
                    }
                }
                Err(err)
            }
        }
    }
}

fn sidecar_path(base: &Path, suffix: &str) -> PathBuf {
    let mut s = base.as_os_str().to_os_string();
    s.push(suffix);
    PathBuf::from(s)
}

fn remove_if_exists(path: &Path) -> AppResult<()> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(AppError::Io(e)),
    }
}
