# Security Architecture — XakuFinance 1.0.0

**Status:** Implemented and verified.  
**Threat Model:** Single-user, local-first desktop financial workspace (`Windows x64`, future `macOS`/`Linux`).

---

## 1. Security Controls Implemented

| Layer | Mechanism | Details |
|---|---|---|
| **Database Encryption at Rest** | **SQLCipher 4 (AES-256)** via bundled static OpenSSL | Enforced in `DatabaseManager::open_configured_connection`; startup aborts cleanly if `PRAGMA cipher_version` is empty. Verified in [`sqlcipher_verification.rs`](../../src-tauri/tests/sqlcipher_verification.rs) (raw database header bytes cannot be read as plaintext SQLite). |
| **Master Key Protection** | **OS Credential Store** (`keyring` crate) | Randomly generated 32-byte key (`OsRng`, 64 hex chars) stored under service `com.xakuprojects.xakufinance`, account `db_master_key` in Windows Credential Manager (`security/keystore.rs`). Never written plaintext into config files or source code. |
| **Optional Application Lock** | **Argon2id** session lock | Disabled by default for zero-friction desktop startup. When configured in Settings (`set_app_lock`), PIN/password hashes use salted Argon2id (`app_settings.app_lock`) without altering SQLCipher keyring encryption. |
| **Portable Encrypted Backups** | **Argon2id Key Derivation + Rekeyed SQLCipher `.zip`** | Passphrase backups generate a random salt (`OsRng`), derive a fresh 256-bit key via Argon2id, re-key an isolated hot backup DB (`PRAGMA rekey`), and verify SHA-256 checksums before restore. Verified in [`backup_restore.rs`](../../src-tauri/tests/backup_restore.rs). |
| **WebView Content Security Policy (CSP)** | Strict Offline CSP (`tauri.conf.json`) | `"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src ipc: http://ipc.localhost https://ipc.localhost"`. Theme initialization script lives in `/theme-init.js` (zero inline JS). |
| **Least-Privilege Tauri Capabilities** | [`capabilities/default.json`](../../src-tauri/capabilities/default.json) | Only grants `core:default`, `dialog:allow-open`, `dialog:allow-save`, `notification:default`, `opener:allow-open-path`, `process:default`, `window-state:default` to the `main` window. Zero shell command execution, zero unrestricted filesystem scopes. |
| **Accounting & Audit Immutability** | SQLite `BEFORE UPDATE/DELETE` Triggers | Blocks tampering with posted `journal_entry`, `posting`, and `txn_transaction_audit` rows. |
| **Export Injection Protection** | Formula Neutralization | `sanitize_spreadsheet_cell` in `domain/exports.rs` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'` in CSV and Excel (`.xlsx`) exports. |

---

## 2. Dependency & Supply-Chain Audit Status (2026-12-07)

- **Removed 0.1.0 Python/Server Stack:** Entire Django, DRF, PostgreSQL, Redis, Celery, PyJWT, Fernet, and Docker Compose surface removed cleanly.
- **Root Node (`npm audit --omit=dev`):** **0 vulnerabilities** (`@tauri-apps/cli`).
- **Frontend Production Dependencies (`npm --prefix frontend audit --omit=dev`):**
  - `cross-spawn` patched cleanly from `7.0.6` to `7.1.2` via `npm audit fix` (resolving 3 critical advisories in dev tooling).
  - Remaining advisory: `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`, high severity memory exhaustion on oversized constrained collections; remediation requires breaking major upgrade to `zod 4.x`, incompatible with `@hookform/resolvers ^3.9.1`). Mitigated in XakuFinance desktop because `zod` validates only local single-user UI form schemas with fixed inputs rather than untrusted network payloads.
  - Dev-only advisories (`vitest`/`@vitest/mocker`/`vite`/`esbuild`/`tinypool`) affect test tooling only and are excluded from production Tauri bundles (`frontend/dist`).
- **Rust Dependencies (`Cargo.toml` / `Cargo.lock`):** Static checks clean (`cargo clippy --all-targets -- -D warnings`); `cargo-audit` binary is not installed in the current local shell and is recommended to add cleanly in security CI checks.
