use std::sync::Mutex;

use rand::rngs::OsRng;
use rand::RngCore;

use crate::errors::{AppError, AppResult};

const KEYRING_SERVICE: &str = "com.xakuprojects.xakufinance";
const KEYRING_ACCOUNT: &str = "db_master_key";

/// Manages the local database encryption key via OS credential storage (or in-memory for tests).
pub enum KeyStore {
    OsKeyring,
    InMemory(Mutex<Option<String>>),
}

impl KeyStore {
    pub fn os_default() -> Self {
        Self::OsKeyring
    }

    pub fn in_memory(initial_hex: Option<String>) -> Self {
        Self::InMemory(Mutex::new(initial_hex))
    }

    /// Generate a cryptographically random 32-byte key encoded as 64 lowercase hex characters.
    pub fn generate_hex_key() -> String {
        let mut bytes = [0u8; 32];
        OsRng.fill_bytes(&mut bytes);
        hex::encode(bytes)
    }

    /// Fetch the existing database master key or securely provision and persist a new one.
    pub fn get_or_create_db_key(&self) -> AppResult<String> {
        match self {
            Self::OsKeyring => {
                let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT).map_err(|e| {
                    AppError::Encryption(format!("Failed to access OS credential store: {e}"))
                })?;

                match entry.get_password() {
                    Ok(existing) => {
                        Self::validate_hex_key(&existing)?;
                        Ok(existing)
                    }
                    Err(keyring::Error::NoEntry) => {
                        let new_key = Self::generate_hex_key();
                        entry.set_password(&new_key).map_err(|e| {
                            AppError::Encryption(format!(
                                "Failed to store database key in OS credential store: {e}"
                            ))
                        })?;
                        Ok(new_key)
                    }
                    Err(err) => Err(AppError::Encryption(format!(
                        "Failed to read database key from OS credential store: {err}"
                    ))),
                }
            }
            Self::InMemory(slot) => {
                let mut guard = slot
                    .lock()
                    .map_err(|_| AppError::Internal("KeyStore mutex poisoned".to_string()))?;
                if let Some(existing) = guard.as_ref() {
                    Self::validate_hex_key(existing)?;
                    return Ok(existing.clone());
                }
                let new_key = Self::generate_hex_key();
                *guard = Some(new_key.clone());
                Ok(new_key)
            }
        }
    }

    pub fn validate_hex_key(key_hex: &str) -> AppResult<()> {
        if key_hex.len() != 64 || !key_hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(AppError::Encryption(
                "Invalid database key format; expected 64 hex characters".to_string(),
            ));
        }
        Ok(())
    }
}
