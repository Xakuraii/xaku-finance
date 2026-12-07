use std::path::Path;
use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};

use crate::config::paths::AppPaths;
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
    pub initialized_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthReport {
    pub ok: bool,
    pub cipher_version: String,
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
    cipher_version: String,
}

impl DatabaseManager {
    /// Open (or create) the encrypted SQLCipher database and verify all safety PRAGMAs.
    pub fn open(paths: AppPaths, keystore: &KeyStore) -> AppResult<Self> {
        let key_hex = keystore.get_or_create_db_key()?;
        KeyStore::validate_hex_key(&key_hex)?;

        let conn = Self::open_configured_connection(&paths.db_path, &key_hex, false)?;
        let cipher_version = Self::verify_cipher_active(&conn)?;
        Self::verify_quick_check(&conn)?;
        Self::ensure_bootstrap_table(&conn)?;

        Ok(Self {
            paths,
            key_hex,
            writer: Mutex::new(Some(conn)),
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

        // Key must be the very first statement executed on an encrypted SQLCipher database.
        let key_pragma = format!("PRAGMA key = \"x'{key_hex}'\";");
        conn.execute_batch(&key_pragma)
            .map_err(|e| AppError::Encryption(format!("Failed to apply SQLCipher key: {e}")))?;

        // Verify the database header/pages can actually be decrypted before running WAL/schema commands.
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
             PRAGMA foreign_keys = ON;",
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

        // Touch sqlite_master so an incorrect key fails immediately here rather than later.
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

    fn ensure_bootstrap_table(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS app_bootstrap_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                workspace_id TEXT NOT NULL,
                display_name TEXT NOT NULL,
                reporting_currency TEXT NOT NULL CHECK (length(reporting_currency) = 3),
                locale TEXT NOT NULL,
                timezone TEXT NOT NULL,
                theme TEXT NOT NULL CHECK (theme IN ('light', 'dark', 'system')),
                week_start INTEGER NOT NULL CHECK (week_start BETWEEN 1 AND 7),
                schema_version INTEGER NOT NULL DEFAULT 0,
                initialized_at TEXT NOT NULL
            );",
        )?;
        Ok(())
    }

    pub fn paths(&self) -> &AppPaths {
        &self.paths
    }

    pub fn cipher_version(&self) -> &str {
        &self.cipher_version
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

    pub fn health_check(&self) -> AppResult<HealthReport> {
        self.with_writer(|conn| {
            let cipher_version: String =
                conn.query_row("PRAGMA cipher_version;", [], |row| row.get(0))?;
            let quick_check: String =
                conn.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
            let fk: i64 = conn.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
            let journal_mode: String =
                conn.query_row("PRAGMA journal_mode;", [], |row| row.get(0))?;
            let synchronous: i64 = conn.query_row("PRAGMA synchronous;", [], |row| row.get(0))?;

            let integrity_ok = quick_check == "ok";
            let foreign_keys_ok = fk == 1;
            let ok = !cipher_version.trim().is_empty()
                && integrity_ok
                && foreign_keys_ok
                && journal_mode.eq_ignore_ascii_case("wal")
                && synchronous == 2;

            Ok(HealthReport {
                ok,
                cipher_version,
                integrity_ok,
                foreign_keys_ok,
                journal_mode,
                synchronous,
            })
        })
    }

    pub fn get_bootstrap_workspace(&self) -> AppResult<Option<WorkspaceBootstrap>> {
        self.with_writer(|conn| {
            let mut stmt = conn.prepare(
                "SELECT workspace_id, display_name, reporting_currency, locale, timezone, theme, week_start, initialized_at
                 FROM app_bootstrap_state WHERE id = 1;",
            )?;
            let mut rows = stmt.query([])?;
            if let Some(row) = rows.next()? {
                Ok(Some(WorkspaceBootstrap {
                    workspace_id: row.get(0)?,
                    display_name: row.get(1)?,
                    reporting_currency: row.get(2)?,
                    locale: row.get(3)?,
                    timezone: row.get(4)?,
                    theme: row.get(5)?,
                    week_start: row.get(6)?,
                    initialized_at: row.get(7)?,
                }))
            } else {
                Ok(None)
            }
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

        // Validate IANA timezone cleanly via chrono_tz.
        timezone.parse::<chrono_tz::Tz>().map_err(|_| {
            AppError::validation_field("timezone", format!("Invalid IANA timezone: {timezone}"))
        })?;

        let workspace_id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        self.with_writer(|conn| {
            let tx = conn.transaction()?;
            tx.execute(
                "INSERT INTO app_bootstrap_state (
                    id, workspace_id, display_name, reporting_currency, locale, timezone, theme, week_start, schema_version, initialized_at
                 ) VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8)
                 ON CONFLICT(id) DO UPDATE SET
                    display_name = excluded.display_name,
                    reporting_currency = excluded.reporting_currency,
                    locale = excluded.locale,
                    timezone = excluded.timezone,
                    theme = excluded.theme,
                    week_start = excluded.week_start;",
                rusqlite::params![
                    workspace_id,
                    final_name,
                    currency,
                    locale,
                    timezone,
                    theme,
                    week_start,
                    now,
                ],
            )?;
            tx.commit()?;
            Ok(())
        })?;

        self.get_bootstrap_workspace()?
            .ok_or_else(|| AppError::Internal("Failed to read initialized workspace".to_string()))
    }

    /// Close the writer connection cleanly (used prior to atomic database file replacement).
    pub fn close_for_swap(&self) -> AppResult<()> {
        let mut guard = self
            .writer
            .lock()
            .map_err(|_| AppError::Internal("Database writer mutex poisoned".to_string()))?;
        if let Some(conn) = guard.take() {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
            drop(conn);
        }
        Ok(())
    }
}
