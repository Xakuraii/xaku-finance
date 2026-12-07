use std::fs;
use std::path::PathBuf;

use crate::errors::AppResult;

/// Canonical local application directory layout under `%LOCALAPPDATA%/XakuFinance/`.
#[derive(Debug, Clone)]
pub struct AppPaths {
    pub root: PathBuf,
    pub data_dir: PathBuf,
    pub db_path: PathBuf,
    pub auto_backups_dir: PathBuf,
    pub recovery_backups_dir: PathBuf,
    pub config_dir: PathBuf,
    pub logs_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub temp_dir: PathBuf,
}

impl AppPaths {
    /// Construct and materialize all required local directories under `root`.
    pub fn from_root(root: PathBuf) -> AppResult<Self> {
        let data_dir = root.join("data");
        let db_path = data_dir.join("finance.db");
        let backups_dir = root.join("backups");
        let auto_backups_dir = backups_dir.join("automatic");
        let recovery_backups_dir = backups_dir.join("recovery");
        let config_dir = root.join("config");
        let logs_dir = root.join("logs");
        let cache_dir = root.join("cache");
        let temp_dir = root.join("temporary");

        for dir in [
            &root,
            &data_dir,
            &backups_dir,
            &auto_backups_dir,
            &recovery_backups_dir,
            &config_dir,
            &logs_dir,
            &cache_dir,
            &temp_dir,
        ] {
            fs::create_dir_all(dir)?;
        }

        Ok(Self {
            root,
            data_dir,
            db_path,
            auto_backups_dir,
            recovery_backups_dir,
            config_dir,
            logs_dir,
            cache_dir,
            temp_dir,
        })
    }
}
