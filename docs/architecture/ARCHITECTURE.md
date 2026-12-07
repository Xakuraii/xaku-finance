# System Architecture — XakuFinance 1.0.0

**Status:** Implemented and verified (Desktop v1.0.0).  
**Companions:** [`DATABASE.md`](DATABASE.md), [`ACCOUNTING_RULES.md`](ACCOUNTING_RULES.md), [`../api/IPC_SPECIFICATION.md`](../api/IPC_SPECIFICATION.md), [`SECURITY.md`](SECURITY.md), [`../adr/0007-tauri-rust-sqlcipher-desktop.md`](../adr/0007-tauri-rust-sqlcipher-desktop.md).

---

## 1. Architectural Principles

1. **Zero-Server Modular Monolith.** All backend logic lives inside a single compiled Rust binary (`xakufinance_lib`) embedded directly in Tauri 2. No Python sidecar, local HTTP port, PostgreSQL server, Redis broker, or cloud API exists.
2. **Ledger First.** Every financial mutation (`transactions`, `transfers`, `opening_balance`, `debts`, `savings`, `imports`) executes atomically via the Rust `ledger` engine inside a SQLite transaction. No entity owns a mutable authoritative balance column.
3. **Derive, Then Cache.** Account balances, reports, and Safe-to-Spend derive from immutable double-entry `posting` rows. Net worth snapshots carry both `ledger_seq` and `rate_set_hash` for exact invalidation.
4. **Exact Financial Arithmetic.** All monetary amounts are stored and calculated in signed 64-bit integer minor units (`i64`). FX conversions and amortizations use `rust_decimal` (`ROUND_HALF_UP`). Missing FX pairs are flagged explicitly rather than silently converted 1:1.
5. **Local Privacy & Data Ownership.** Encrypted at rest with SQLCipher AES-256, master key stored in Windows Credential Manager (`keyring`), optional Argon2id App Lock, strict offline CSP, and portable cross-device encrypted `.zip` backups.

---

## 2. System Context

```mermaid
graph TB
  subgraph Desktop["XakuFinance Desktop Process (Tauri 2)"]
    UI["React 19 + TypeScript UI\n(TanStack Query, Virtual Tables, Recharts/SVG)"]
    IPC["Tauri IPC Bridge\n(112 Typed Commands, AppError)"]
    DOM["Rust Domain Services\n(Ledger, Accounts, Transactions, Transfers,\nBudgets, Savings, Debts, Analytics, Reports,\nInsights, Import/Export, Migration, Backup)"]
    SEC["Security Layer\n(KeyStore -> Windows Credential Manager,\nArgon2id AppLock & Backup KDF)"]
    DB[("Embedded SQLite 3 + SQLCipher AES-256\n(%LOCALAPPDATA%/XakuFinance/data/finance.db)\nWAL Mode + Triggers + Schema v2")]
    OS["Native OS Integrations\n(File Picker/Save, Native Notifications,\nSingle Instance, Window State)"]
  end

  UI <-->|"ipcInvoke<T>(cmd, args)"| IPC
  IPC <--> DOM
  DOM <--> DB
  DOM <--> SEC
  DOM <--> OS
```

---

## 3. Backend Module Architecture (`src-tauri/src/`)

| Layer | Modules | Responsibility |
|---|---|---|
| **Host & Lifecycle** | `main.rs`, `lib.rs`, `config/paths.rs` | Tauri plugin registration (`single-instance`, `window-state`, `dialog`, `notification`, `opener`, `process`), `%LOCALAPPDATA%` layout, tracing initialization |
| **Database & Migrations** | `database/connection.rs`, `database/migrations.rs` | Mutex-coordinated writer + persistent `query_only` reader connection, `PRAGMA` enforcement, embedded versioned SQL migrations (`0001`–`0002`), atomic file replacement (`replace_database_atomically`) |
| **Security** | `security/keystore.rs`, `security/applock.rs` | OS Credential Manager master key provisioning (`com.xakuprojects.xakufinance`), Argon2id PIN/password App Lock |
| **Domain Core** | `domain/money.rs`, `domain/periods.rs`, `domain/ledger.rs` | Exact `Money` parsing/formatting, `chrono`/`chrono-tz` periods, double-entry journal posting/reversing/reconciliation |
| **Financial Modules** | `domain/{accounts,categories,tags,transactions,transfers,budgets,savings,debts,currency}.rs` | Core double-entry financial workflows and invariants |
| **Intelligence & Docs** | `domain/{analytics,reports,insights,dashboard,notifications,imports,exports,settings}.rs` | Net worth, Safe-to-Spend, daily allowance, emergency fund, reconciled reports, offline insights, CSV/XLSX/PDF/JSON I/O |
| **Portability & Legacy** | `backup/service.rs`, `migration/legacy_v1.rs` | `xakufinance-backup-v1` portable encrypted `.zip` engine and `xakufinance-legacy-export-v1` staging importer |
| **IPC Boundary** | `commands/*.rs`, `errors/mod.rs` | Tauri `#[tauri::command]` bindings mapping domain calls to serialized DTOs and `AppError` envelopes |
