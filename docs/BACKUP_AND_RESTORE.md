# Backup and Restore Architecture (`xakufinance-backup-v1`)

XakuFinance **1.0.0** includes built-in, self-contained encrypted backup and atomic restore workflows accessible both in **Settings → Backup & Restore** and on the first-launch **Welcome** screen.

---

## 1. Portable Encrypted Archive Format

Every backup created by `create_backup` writes a standard `.zip` archive (`xakufinance-backup-v1`) containing:

1. `manifest.json` — Backup metadata, schema version (`2`), app version, backup timestamp, SHA-256 digest of the database payload (`db_sha256`), byte size, entity `record_counts`, encryption flags, and Argon2id KDF parameters (`algorithm`, `salt_hex`, `m_cost`, `t_cost`, `p_cost`).
2. `database.sqlite` — A hot, transactionally consistent snapshot of the SQLCipher database produced via SQLite's online backup API (`rusqlite::backup::Backup`).

### Portable vs Local Key Wrapping

- **Passphrase-protected portable backups (Recommended):** When a user supplies a backup passphrase (`password`), XakuFinance derives a 256-bit SQLCipher raw key using **Argon2id** with a fresh cryptographically random salt (`OsRng`), and re-keys (`PRAGMA rekey`) the exported snapshot to that passphrase-derived key. Because the key derives strictly from the user's passphrase + `manifest.json` salt, **the `.zip` restores cleanly on any machine** even after OS reinstallation or hardware migration without access to the original machine's Windows Credential Manager entry.
- **Automatic scheduled backups:** Scheduled backups generated without interactive prompt re-use the active workspace's SQLCipher encryption into `backups/automatic/` with full SHA-256 verification and automatic retention pruning (manual backups are never pruned by automatic retention).

---

## 2. Verification & Atomic Restore Guarantees

Before modifying live data, both `verify_backup` and `restore_backup` run a multi-stage verification gate:

1. Open and validate the `.zip` structure (`manifest.json` + `database.sqlite`).
2. Validate `manifest.format == "xakufinance-backup-v1"` and `schema_version <= SUPPORTED_SCHEMA_VERSION (2)`.
3. Verify the exact **SHA-256 checksum** (`db_sha256`) of the extracted SQLite payload against the manifest before attempting decryption.
4. Decrypt in an isolated staging path under `temporary/` (prompting for the backup passphrase if `is_portable == true`).
5. Run schema migrations if restoring an older compatible schema version (`1 -> 2`).
6. Assert `PRAGMA quick_check == ok`, `PRAGMA foreign_key_check` is empty, and double-entry `reconcile_ledger` confirms zero accounting drift.
7. Save a pre-restore safety snapshot to `backups/recovery/` before atomically swapping the verified database into `data/finance.db` (`replace_database_atomically`).

If the user enters an incorrect passphrase or a `.zip` / database file is corrupted or tampered with, restore aborts before touching `data/finance.db`.

---

## 3. Scheduled Auto-Backups & Retention

- **Configuration (`get_backup_settings` / `update_backup_settings`):** Stored locally in `app_settings` (`auto_enabled`, `interval_hours`, `retention_count`).
- **Startup evaluation (`run_scheduled_backup_if_due`):** On desktop startup and window resume, evaluates elapsed time since the latest automatic backup and creates a new timestamped snapshot in `backups/automatic/` when due, pruning only expired automatic archives beyond `retention_count`.

---

## 4. Test Coverage

Verified in `src-tauri/tests/backup_restore.rs`:

- `portable_encrypted_zip_roundtrip_and_cross_device_restore` — End-to-end backup with passphrase, restore into a separate environment with a completely different OS key, parity check across accounts/transactions/ledgers.
- `tampered_backup_archive_rejected_without_touching_live_db` — Bit-flipped/tampered `.zip` archive rejected by SHA-256 check with zero live DB mutation.
- `automatic_backup_retention_pruning_preserves_manual_backups` — Confirms automatic retention pruning deletes only aged automatic snapshots while retaining manual backups indefinitely.
