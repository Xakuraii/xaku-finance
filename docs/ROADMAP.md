# Development Roadmap — XakuFinance

**Current Release:** **1.0.0** (Shipped 2026-12-07 on Windows x64)  
**Architecture:** Tauri 2 · Rust · Embedded SQLCipher 4 · React 19 + TypeScript

---

## Completed Milestones

### `0.1.0` — Initial Web Prototype (Superseded)
Built and verified the double-entry financial model (`USD`/`KHR`), budgets, savings, debts, Net Worth, Safe-to-Spend, Daily Allowance, Emergency Fund, reports, and imports using Django 5.2 + PostgreSQL 16 + React 19 SPA.

### `1.0.0` — Local-First Desktop Re-Architecture (Completed 2026-12-07)
1. **Desktop Host & Storage Foundation:** Built Tauri 2 host, 112 typed IPC commands, Windows Credential Manager `KeyStore`, and embedded SQLCipher 4 DB (`schema v2`, `WAL`, `synchronous = FULL`, `foreign_keys = ON`, immutability triggers).
2. **Zero-Auth Desktop UX:** Replaced online authentication/JWT/OAuth with immediate single-user local launch, optional Argon2id App Lock, offline `@fontsource/*` fonts, and strict CSP (`script-src 'self'`).
3. **Full Financial Core & Planning Parity:** Re-engineered all double-entry ledger, accounts, transactions, splits, tags, cross-currency FX transfers, budgets/rollovers, savings goals/earmarks, debts/amortizations, Safe-to-Spend, Daily Allowance, Emergency Fund, 8 reconciled reports, offline Insights, and CSV/XLSX/PDF/JSON I/O in Rust, resolving all 21 audited `0.1.0` defects.
4. **Legacy 0.1.0 Migration & Portable Encrypted Backups:** Implemented isolated SQLCipher staging importer (`xakufinance-legacy-export-v1`) and cross-device Argon2id-rekeyed portable `.zip` backups (`xakufinance-backup-v1`) with SHA-256 verification and atomic swaps.
5. **Performance Optimization & Release Packaging:** Added schema `v2` covering/partial indexes, `128 MB` page cache, persistent reader handle, report scan consolidation, `@tanstack/react-virtual` transaction table virtualization, Criterion/`benchmark_suite` (`1k`–`1M` rows), CI/release workflows, and Windows NSIS/MSI bundles.

---

## Future Roadmap (`1.1.x+`)

- **Cross-Platform Desktop Packaging:** macOS (`.dmg` / Apple Keychain `keyring` feature) and Linux (`.AppImage` / `.deb` + Secret Service `keyring` feature).
- **Large-Ledger Monthly Materialization:** Pre-aggregated monthly ledger summaries so uncached 12-month reports stay `< 50 ms` even above `500,000+` transactions.
- **Hardware AES OpenSSL Release Builds:** Enable `nasm` in Windows CI/release environments to remove `OPENSSL_NO_ASM=1` software AES overhead.
- **Signed Auto-Updater Distribution:** Configure `TAURI_SIGNING_PRIVATE_KEY` secrets for zero-click in-app updates via `tauri-plugin-updater`.
