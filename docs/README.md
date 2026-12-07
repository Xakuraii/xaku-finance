# XakuFinance 1.0.0 Documentation

Complete, up-to-date documentation for **XakuFinance 1.0.0** (Tauri 2 + Rust + Embedded SQLCipher + React 19 desktop application).

## Documentation Map

### 1. System Architecture & IPC
- [`architecture/ARCHITECTURE.md`](architecture/ARCHITECTURE.md) — Modular monolith layout, Tauri 2 host, plugins, and IPC bridge.
- [`architecture/DATABASE.md`](architecture/DATABASE.md) — Embedded SQLite 3 + SQLCipher AES-256 schema (`v1`–`v2`), PRAGMAs, triggers, and covering indexes.
- [`architecture/ACCOUNTING_RULES.md`](architecture/ACCOUNTING_RULES.md) — Immutable double-entry ledger invariants, `i64` minor units, `rust_decimal` rounding, and FX policies.
- [`architecture/SECURITY.md`](architecture/SECURITY.md) — SQLCipher + Windows Credential Manager keystore, Argon2id App Lock, portable `.zip` KDF, offline CSP, and dependency audit.
- [`architecture/DESIGN_SYSTEM.md`](architecture/DESIGN_SYSTEM.md) — Obsidian (`#0B0E11`) and Binance Gold (`#F0B90B`) design tokens with self-hosted `@fontsource/*` typography.
- [`architecture/REPOSITORY_STRUCTURE.md`](architecture/REPOSITORY_STRUCTURE.md) — Repository layout and directory responsibilities.
- [`api/IPC_SPECIFICATION.md`](api/IPC_SPECIFICATION.md) — Complete catalog of all 112 typed Tauri 2 IPC commands and `AppError` envelopes.
- [`adr/`](adr/) — Core Architecture Decision Records (`0001`–`0003`, [`0007-tauri-rust-sqlcipher-desktop.md`](adr/0007-tauri-rust-sqlcipher-desktop.md)).

### 2. Migration, Backup, Privacy & Performance
- [`MIGRATION_GUIDE.md`](MIGRATION_GUIDE.md) — Importing 0.1.0 PostgreSQL exports (`xakufinance-legacy-export-v1`) safely into 1.0.0 SQLCipher.
- [`BACKUP_AND_RESTORE.md`](BACKUP_AND_RESTORE.md) — Cross-device portable encrypted `.zip` backups (`xakufinance-backup-v1`), retention, and atomic restore.
- [`PRIVACY.md`](PRIVACY.md) — Local-first data footprint, zero-telemetry guarantee, export sanitization, and workspace reset.
- [`PERFORMANCE.md`](PERFORMANCE.md) — Release benchmarks (`1k`–`1M` rows), optimizations, and SQLite `EXPLAIN QUERY PLAN` audit.

### 3. Parity, Verification & Release Operations
- [`FEATURE_PARITY.md`](FEATURE_PARITY.md) — Complete `0.1.0 → 1.0.0` feature matrix and 21 resolved legacy defects.
- [`specifications/TESTING.md`](specifications/TESTING.md) — Rust unit/integration/`proptest` suites (`27` tests), Vitest (`47` tests), and Criterion benchmarks.
- [`specifications/ACCEPTANCE_CRITERIA.md`](specifications/ACCEPTANCE_CRITERIA.md) — Verified XakuFinance 1.0.0 desktop acceptance checklist.
- [`RELEASE_GUIDE.md`](RELEASE_GUIDE.md) — Developer build prerequisites and automated Windows NSIS/MSI release workflow.
- [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) — Windows build env, OS Credential Manager, backup/migration checks, and FX notices.
- [`ROADMAP.md`](ROADMAP.md) & [`CHANGELOG.md`](CHANGELOG.md) — Completed `1.0.0` milestones, changelog, and future targets.
