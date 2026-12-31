use chrono::Utc;
use rusqlite::Connection;

use crate::errors::{AppError, AppResult};

struct Migration {
    version: i64,
    name: &'static str,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "0001_initial_schema",
        sql: include_str!("../../migrations/0001_initial_schema.sql"),
    },
    Migration {
        version: 2,
        name: "0002_performance_indexes",
        sql: include_str!("../../migrations/0002_performance_indexes.sql"),
    },
    Migration {
        version: 3,
        name: "0003_account_storage_group",
        sql: include_str!("../../migrations/0003_account_storage_group.sql"),
    },
    Migration {
        version: 4,
        name: "0004_liability_direction",
        sql: include_str!("../../migrations/0004_liability_direction.sql"),
    },
    Migration {
        version: 5,
        name: "0005_user_ux_upgrades",
        sql: include_str!("../../migrations/0005_user_ux_upgrades.sql"),
    },
];

/// Ensure the migration tracking table exists and apply any pending migrations atomically.
pub fn run_migrations(conn: &mut Connection) -> AppResult<i64> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS _schema_migrations (
            version     INTEGER PRIMARY KEY,
            name        TEXT NOT NULL,
            applied_at  TEXT NOT NULL
        );",
    )?;

    let current = current_schema_version(conn)?;

    for migration in MIGRATIONS {
        if migration.version <= current {
            continue;
        }

        let tx = conn.transaction()?;
        tx.execute_batch(migration.sql).map_err(|e| {
            AppError::Database(format!(
                "Failed to apply migration {} ({}): {e}",
                migration.version, migration.name
            ))
        })?;

        let now = Utc::now().to_rfc3339();
        tx.execute(
            "INSERT INTO _schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3);",
            rusqlite::params![migration.version, migration.name, now],
        )?;
        tx.commit()?;
    }

    // Verify referential integrity after applying migrations.
    let mut stmt = conn.prepare("PRAGMA foreign_key_check;")?;
    let mut rows = stmt.query([])?;
    if rows.next()?.is_some() {
        return Err(AppError::Database(
            "Database failed foreign_key_check after migrations".to_string(),
        ));
    }

    current_schema_version(conn)
}

/// Return the highest applied migration version (0 if none).
pub fn current_schema_version(conn: &Connection) -> AppResult<i64> {
    let version: i64 = conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM _schema_migrations;",
        [],
        |row| row.get(0),
    )?;
    Ok(version)
}
