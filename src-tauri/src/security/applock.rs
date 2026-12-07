use std::sync::RwLock;

use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::Argon2;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::database::connection::DatabaseManager;
use crate::errors::{AppError, AppResult};

const APP_LOCK_SETTINGS_KEY: &str = "app_lock";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredAppLockConfig {
    enabled: bool,
    mode: String, // "pin" | "password"
    password_hash: String,
    auto_lock_minutes: u32,
    updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppLockStatus {
    pub enabled: bool,
    pub locked: bool,
    pub mode: Option<String>,
    pub auto_lock_minutes: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SetAppLockInput {
    pub secret: String,
    pub mode: Option<String>,
    pub auto_lock_minutes: Option<u32>,
    pub current_secret: Option<String>,
}

/// In-memory session lock state backed by an optional Argon2id hash in `app_settings`.
/// Disabled by default for zero-friction single-user desktop startup.
pub struct AppLockState {
    locked: RwLock<bool>,
}

impl AppLockState {
    pub fn load(db: &DatabaseManager) -> AppResult<Self> {
        let enabled = db.with_reader(|conn| {
            Ok(load_stored_config(conn)?
                .map(|c| c.enabled)
                .unwrap_or(false))
        })?;
        Ok(Self {
            locked: RwLock::new(enabled),
        })
    }

    pub fn is_locked(&self) -> bool {
        self.locked.read().map(|g| *g).unwrap_or(false)
    }

    pub fn set_locked(&self, value: bool) {
        if let Ok(mut guard) = self.locked.write() {
            *guard = value;
        }
    }

    pub fn reload_from_db(&self, db: &DatabaseManager) -> AppResult<()> {
        let enabled = db.with_reader(|conn| {
            Ok(load_stored_config(conn)?
                .map(|c| c.enabled)
                .unwrap_or(false))
        })?;
        self.set_locked(enabled);
        Ok(())
    }

    pub fn status(&self, conn: &Connection) -> AppResult<AppLockStatus> {
        let cfg = load_stored_config(conn)?;
        match cfg {
            Some(c) if c.enabled => Ok(AppLockStatus {
                enabled: true,
                locked: self.is_locked(),
                mode: Some(c.mode),
                auto_lock_minutes: c.auto_lock_minutes,
            }),
            _ => Ok(AppLockStatus {
                enabled: false,
                locked: false,
                mode: None,
                auto_lock_minutes: 0,
            }),
        }
    }
}

fn load_stored_config(conn: &Connection) -> AppResult<Option<StoredAppLockConfig>> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM app_settings WHERE key = ?1;",
            params![APP_LOCK_SETTINGS_KEY],
            |r| r.get(0),
        )
        .optional()?;
    match raw {
        Some(json_str) => {
            let cfg: StoredAppLockConfig = serde_json::from_str(&json_str)
                .map_err(|e| AppError::Database(format!("Corrupt app_lock configuration: {e}")))?;
            Ok(Some(cfg))
        }
        None => Ok(None),
    }
}

fn hash_secret(secret: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let hash = argon2
        .hash_password(secret.as_bytes(), &salt)
        .map_err(|e| AppError::Encryption(format!("Failed to hash lock secret: {e}")))?;
    Ok(hash.to_string())
}

fn verify_secret(secret: &str, phc_hash: &str) -> AppResult<bool> {
    let parsed = PasswordHash::new(phc_hash)
        .map_err(|e| AppError::Encryption(format!("Invalid stored lock hash: {e}")))?;
    Ok(Argon2::default()
        .verify_password(secret.as_bytes(), &parsed)
        .is_ok())
}

pub fn set_app_lock(
    conn: &mut Connection,
    state: &AppLockState,
    input: SetAppLockInput,
) -> AppResult<AppLockStatus> {
    let mode = input.mode.unwrap_or_else(|| "pin".to_string());
    if !matches!(mode.as_str(), "pin" | "password") {
        return Err(AppError::validation_field(
            "mode",
            "App lock mode must be 'pin' or 'password'",
        ));
    }

    let secret = input.secret.trim();
    if mode == "pin" && (secret.len() < 4 || !secret.chars().all(|c| c.is_ascii_digit())) {
        return Err(AppError::validation_field(
            "secret",
            "PIN must be at least 4 numeric digits",
        ));
    }
    if mode == "password" && secret.len() < 6 {
        return Err(AppError::validation_field(
            "secret",
            "Password must be at least 6 characters",
        ));
    }

    if let Some(existing) = load_stored_config(conn)? {
        if existing.enabled {
            let current = input.current_secret.as_deref().unwrap_or("");
            if !verify_secret(current, &existing.password_hash)? {
                return Err(AppError::PermissionDenied(
                    "Current PIN or password is incorrect".into(),
                ));
            }
        }
    }

    let auto_lock_minutes = input.auto_lock_minutes.unwrap_or(15);
    let now = Utc::now().to_rfc3339();
    let cfg = StoredAppLockConfig {
        enabled: true,
        mode,
        password_hash: hash_secret(secret)?,
        auto_lock_minutes,
        updated_at: now.clone(),
    };
    let json = serde_json::to_string(&cfg)
        .map_err(|e| AppError::Internal(format!("Serialize app_lock config: {e}")))?;

    conn.execute(
        "INSERT INTO app_settings (key, value_json, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET
            value_json = excluded.value_json,
            updated_at = excluded.updated_at;",
        params![APP_LOCK_SETTINGS_KEY, json, now],
    )?;

    state.set_locked(false);
    state.status(conn)
}

pub fn unlock_app(
    conn: &Connection,
    state: &AppLockState,
    secret: &str,
) -> AppResult<AppLockStatus> {
    let cfg = load_stored_config(conn)?;
    match cfg {
        Some(c) if c.enabled => {
            if !verify_secret(secret.trim(), &c.password_hash)? {
                return Err(AppError::PermissionDenied(
                    "Incorrect PIN or password".into(),
                ));
            }
            state.set_locked(false);
            state.status(conn)
        }
        _ => {
            state.set_locked(false);
            state.status(conn)
        }
    }
}

pub fn lock_app_now(conn: &Connection, state: &AppLockState) -> AppResult<AppLockStatus> {
    let cfg = load_stored_config(conn)?;
    if cfg.as_ref().map(|c| c.enabled).unwrap_or(false) {
        state.set_locked(true);
    }
    state.status(conn)
}

pub fn disable_app_lock(
    conn: &mut Connection,
    state: &AppLockState,
    current_secret: Option<&str>,
) -> AppResult<AppLockStatus> {
    if let Some(c) = load_stored_config(conn)? {
        if c.enabled {
            let provided = current_secret.unwrap_or("");
            if !verify_secret(provided.trim(), &c.password_hash)? {
                return Err(AppError::PermissionDenied(
                    "Current PIN or password is required to disable app lock".into(),
                ));
            }
        }
    }

    conn.execute(
        "DELETE FROM app_settings WHERE key = ?1;",
        params![APP_LOCK_SETTINGS_KEY],
    )?;
    state.set_locked(false);
    state.status(conn)
}
