# Privacy & Data Ownership — XakuFinance 1.0.0

XakuFinance is built around **absolute local ownership**: your financial records stay exclusively on your computer, encrypted at rest, with zero server infrastructure and zero telemetry.

---

## 1. Zero Cloud, Zero Telemetry, Zero Accounts

- **No registration or online login:** XakuFinance does not create user accounts, sync tokens, analytics cookies, crash telemetry beacons, or advertising identifiers.
- **No external API dependency:** All ledger calculations, budgets, savings projections, debt amortization, Safe-to-Spend, Daily Allowance, Emergency Fund analytics, financial reports, and Smart Financial Insights execute 100% locally inside the Rust binary.
- **Strict Content Security Policy (CSP):** Configured in [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json):
  `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src ipc: http://ipc.localhost https://ipc.localhost`
  No third-party CDNs (Google Fonts, analytics scripts, or remote assets) are requested or allowed at runtime; typography (`Inter`, `Plus Jakarta Sans`, `JetBrains Mono`) is bundled locally via `@fontsource/*`.

---

## 2. Local Storage Footprint

All user state lives cleanly inside your OS application local data folder (`%LOCALAPPDATA%\XakuFinance\` on Windows), managed by `AppPaths`:

| Subdirectory | Purpose | Encryption |
|---|---|---|
| `data/finance.db` | Canonical double-entry ledger, accounts, transactions, settings | SQLCipher AES-256 (32-byte key in Windows Credential Manager) |
| `backups/automatic/` | Scheduled automatic backups | SQLCipher AES-256 inside `.zip` + SHA-256 manifest |
| `backups/recovery/` | Automatic safety snapshots written prior to migration, restore, or reset | SQLCipher AES-256 |
| `config/` | Local desktop metadata | Local OS user permissions |
| `logs/` | Diagnostic logs (never transmitted externally; redact sensitive fields) | Local OS user permissions |
| `temporary/` | Ephemeral staging files for migration/restore (cleaned automatically) | Encrypted staging SQLCipher during swaps |

Users can inspect exact paths and database file sizes anytime via **Settings → Storage & Maintenance** (`get_storage_diagnostics`).

---

## 3. Data Portability & Exports

Via **Settings → Storage & Maintenance** or **Reports**, users can export their data (`export_data`) to any location chosen via native OS file save dialogs (`tauri-plugin-dialog`) in four formats:

- **CSV** (UTF-8, formula-injection neutralized via `'=` / `'+` / `'-` / `'@` prefixing)
- **Excel (`.xlsx`)** via `rust_xlsxwriter` (formula-injection neutralized)
- **PDF** via native Rust `pdf-writer`
- **JSON** (structured local workspace archive)

---

## 4. Full Local Data Reset

Users can clear their local workspace at any time via **Settings → Storage & Maintenance → Reset Local Data** (`reset_local_data`):

1. Optionally creates a verified recovery backup in `backups/recovery/` immediately prior to wipe.
2. Replaces `data/finance.db` with a freshly initialized SQLCipher workspace, resets schema v2 migrations and seeded currencies, and clears `AppLockState`.
3. Never leaks orphaned plaintext temp files.
