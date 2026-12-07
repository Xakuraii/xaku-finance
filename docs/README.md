# XakuFinance Documentation

Documentation for **XakuFinance 1.0.0** (Tauri 2 + Rust + Embedded SQLCipher + React 19 local-first desktop personal finance application).

## Documentation Structure

### 1. API & IPC Contracts ([`api/`](api/))
- [`IPC_SPECIFICATION.md`](api/IPC_SPECIFICATION.md) — Complete specification of all 112 Tauri 2 IPC commands and `AppError` envelopes.
- [`API_SPECIFICATION.md`](api/API_SPECIFICATION.md) & [`openapi.yaml`](api/openapi.yaml) — Historical 0.1.0 REST specification preserved for legacy reference.

### 2. Architecture & Security ([`architecture/`](architecture/))
- [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) — Desktop modular monolith, Tauri plugins, IPC bridge, and domain layers.
- [`DATABASE.md`](architecture/DATABASE.md) — SQLite 3 + SQLCipher AES-256 schema (v1–v2), PRAGMAs, triggers, and covering indexes.
- [`ACCOUNTING_RULES.md`](architecture/ACCOUNTING_RULES.md) — Immutable double-entry ledger rules, integer minor units (`i64`), `rust_decimal` rounding, and reconciliation.
- [`SECURITY.md`](architecture/SECURITY.md) — SQLCipher + Windows Credential Manager keystore, Argon2id App Lock, portable `.zip` KDF, offline CSP, and dependency audits.
- [`DESIGN_SYSTEM.md`](architecture/DESIGN_SYSTEM.md) — Obsidian (`#0B0E11`) and Binance Gold (`#F0B90B`) design tokens with bundled `@fontsource/*` typography.
- [`REPOSITORY_STRUCTURE.md`](architecture/REPOSITORY_STRUCTURE.md) — Repository layout and module boundaries.
- [`adr/`](adr/) — Architecture Decision Records (`0001`–`0007`, including [`0007-tauri-rust-sqlcipher-desktop.md`](adr/0007-tauri-rust-sqlcipher-desktop.md)).

### 3. Operations, Migration, Backup & Performance
- [`MIGRATION_GUIDE.md`](MIGRATION_GUIDE.md) — Migrating 0.1.0 PostgreSQL data via `xakufinance-legacy-export-v1` with checksum & ledger parity checks.
- [`BACKUP_AND_RESTORE.md`](BACKUP_AND_RESTORE.md) — Cross-device portable encrypted `.zip` backups (`xakufinance-backup-v1`), retention, and atomic restore.
- [`PRIVACY.md`](PRIVACY.md) — Zero-cloud ownership, strict CSP, export sanitization, and local data reset.
- [`PERFORMANCE.md`](PERFORMANCE.md) — 1.0.0 release benchmarks (`1k` to `1,000,000` transactions), optimizations, and `EXPLAIN QUERY PLAN` evidence.
- [`PERFORMANCE_BASELINE_0.1.0.md`](PERFORMANCE_BASELINE_0.1.0.md) — Historical 0.1.0 Django + PostgreSQL baseline measurements.
- [`RELEASE_GUIDE.md`](RELEASE_GUIDE.md) — Building, verifying, and packaging Windows NSIS/MSI installers.
- [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) — Build toolchain, SQLCipher key store, backup/migration checks, and FX notes.

### 4. Specifications & Parity ([`specifications/`](specifications/))
- [`../FEATURE_PARITY.md`](FEATURE_PARITY.md) — Complete 0.1.0 → 1.0.0 feature matrix and 21 resolved legacy defects register.
- [`SRS.md`](specifications/SRS.md), [`FEATURE_MATRIX.md`](specifications/FEATURE_MATRIX.md), [`PLANNING_REVIEW.md`](specifications/PLANNING_REVIEW.md), [`RISKS.md`](specifications/RISKS.md)
- [`TESTING.md`](specifications/TESTING.md) — Financial-integrity test pyramid (`cargo test`, `proptest`, `vitest`, `criterion`).
- [`ACCEPTANCE_CRITERIA.md`](specifications/ACCEPTANCE_CRITERIA.md) — V1.0 desktop release checklist.

### 5. Roadmap, Changelog & Historical Reports
- [`ROADMAP.md`](ROADMAP.md) — Project milestones and v1.0.0 completion record.
- [`CHANGELOG.md`](CHANGELOG.md) — Chronological release log.
- [`reports/`](reports/) — Historical 0.1.0 phase reports.
