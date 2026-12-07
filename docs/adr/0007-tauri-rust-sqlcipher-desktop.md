# ADR 0007: Local-First Desktop Architecture (Tauri 2 + Rust + Embedded SQLCipher)

- **Date:** 2026-12-07
- **Status:** Accepted (Supersedes the 0.1.0 web/Django/PostgreSQL architecture decisions)

---

## Context

XakuFinance 0.1.0 proved the double-entry financial domain model using Django 5.2, PostgreSQL 16, Redis/Celery, and JWT/OAuth identity management. However, operating a personal finance application as a multi-container web server introduced:

1. Mandatory hosting/server maintenance, Docker, Python, and PostgreSQL setup for users.
2. Online registration, session rotation, and credential storage complexity for a strictly single-user application.
3. Network latency and serialization overhead between React and Django REST endpoints.

## Decision

Re-architect **XakuFinance 1.0.0** as a zero-server, offline-first desktop modular monolith:

1. **Desktop Host & IPC (`Tauri 2` + `Rust`)**:
   - Replace Django/DRF/Celery/Redis with a compiled Rust backend inside `src-tauri/`.
   - Expose 112 strictly typed Tauri IPC commands via `tauri::generate_handler!` with structured `AppError` envelopes, eliminating localhost HTTP servers, Python sidecars, and online auth.
2. **Embedded Encrypted Storage (`SQLite 3` + `SQLCipher` via `rusqlite`)**:
   - Replace PostgreSQL with an embedded SQLCipher database (`data/finance.db`), mandatory `PRAGMA cipher_version` verification, 32-byte random master key stored in Windows Credential Manager (`keyring`), `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON`, and `128 MB` page cache.
   - Preserve exact integer minor units (`i64`) and deterministic decimal FX conversions (`rust_decimal` `ROUND_HALF_UP`).
3. **Zero-Auth Desktop UX & Self-Contained Assets**:
   - Remove JWT/OAuth/2FA/email flows cleanly; support immediate local workspace launch alongside an optional disabled-by-default Argon2id App Lock.
   - Bundle fonts locally (`@fontsource/*`) and enforce strict offline CSP (`script-src 'self'`).
4. **Validated Migration & Portable Backups**:
   - Provide an isolated SQLCipher staging importer (`xakufinance-legacy-export-v1`) and cross-device Argon2id-rekeyed portable `.zip` backups (`xakufinance-backup-v1`).

## Consequences

- **Positive:** \$0 hosting cost, 100% offline operation, instant sub-millisecond read queries, full user ownership of encrypted data files, single-installer Windows deployment (`nsis` / `msi`), and elimination of 21 verified 0.1.0 domain/concurrency/currency defects.
- **Trade-offs:** No cloud multi-device real-time sync in 1.0.0; cross-machine portability is handled via explicit encrypted portable `.zip` backups.
