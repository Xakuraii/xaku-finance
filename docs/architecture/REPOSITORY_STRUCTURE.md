# Repository Structure — XakuFinance 1.0.0

```text
XakuFinance/
├── .github/
│   └── workflows/               # GitHub Actions CI & Windows NSIS/MSI release workflows
├── docs/
│   ├── adr/                     # Core Architecture Decision Records (0001–0003, 0007)
│   ├── api/                     # IPC_SPECIFICATION.md (112 typed Tauri commands)
│   ├── architecture/            # ARCHITECTURE.md, DATABASE.md, ACCOUNTING_RULES.md, DESIGN_SYSTEM.md, SECURITY.md, REPOSITORY_STRUCTURE.md
│   ├── specifications/          # ACCEPTANCE_CRITERIA.md, TESTING.md
│   ├── BACKUP_AND_RESTORE.md    # Encrypted portable zip backup & atomic restore architecture
│   ├── CHANGELOG.md             # Release & migration history
│   ├── FEATURE_PARITY.md        # 0.1.0 -> 1.0.0 parity matrix & 21 resolved legacy defects
│   ├── MIGRATION_GUIDE.md       # Legacy 0.1.0 JSON -> 1.0.0 SQLCipher guide
│   ├── PERFORMANCE.md           # Release benchmarks (1k–1M), optimizations & EXPLAIN QUERY PLAN
│   ├── PRIVACY.md               # Local-first privacy & zero-telemetry guarantees
│   ├── README.md                # Documentation index
│   ├── RELEASE_GUIDE.md         # Windows build & release runbook
│   ├── ROADMAP.md               # Delivery milestones & future targets
│   └── TROUBLESHOOTING.md       # Build & runtime diagnostics
├── frontend/
│   ├── public/                  # Static offline assets (/XakuFinance.svg, /theme-init.js)
│   ├── src/
│   │   ├── app/                 # Router (React.lazy routes) & QueryClient providers
│   │   ├── components/          # Accessible shared UI primitives & ErrorBoundary
│   │   ├── features/            # Domain modules (accounts, analytics, backup, budgets, dashboard, debts, emergency-fund, imports, migration, notifications, privacy, savings, settings, transactions, transfers, welcome)
│   │   ├── lib/                 # ipcInvoke bridge, workspace context, minor-unit money formatting
│   │   └── styles/              # Tailwind CSS v4 tokens (#0B0E11 obsidian & #F0B90B gold)
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── scripts/                     # One-click Windows PowerShell & batch launcher/test/build helpers
│   ├── dev.bat / dev.ps1        # Configure Perl/OpenSSL env & launch XakuFinance in dev mode
│   ├── run.bat / run.ps1        # Launch compiled 1.0.0 release desktop app (builds if missing)
│   ├── test.ps1                 # Run full frontend + Rust verification suite
│   └── build.bat / build.ps1    # Build Windows x64 release binary, NSIS & MSI installers
├── src-tauri/
│   ├── benches/                 # Criterion micro-benchmarks (financial_benchmarks.rs)
│   ├── capabilities/            # Tauri least-privilege capabilities (default.json)
│   ├── examples/                # Scale benchmark harness (benchmark_suite.rs)
│   ├── icons/                   # Windows .ico, macOS .icns, PNG desktop icons
│   ├── migrations/              # Embedded versioned SQLite/SQLCipher migrations (0001, 0002)
│   ├── src/
│   │   ├── backup/              # Encrypted zip backup & atomic restore engine
│   │   ├── commands/            # 112 Tauri IPC command handlers
│   │   ├── config/              # AppPaths (%LOCALAPPDATA%/XakuFinance/)
│   │   ├── database/            # SQLCipher DatabaseManager & migrations
│   │   ├── domain/              # Pure Rust accounting, planning, analytics, import/export, insights
│   │   ├── errors/              # AppError IPC error serialization
│   │   ├── migration/           # 0.1.0 JSON staging importer & parity checks
│   │   ├── security/            # OS Credential Manager KeyStore & Argon2id AppLock
│   │   ├── lib.rs               # Tauri builder, plugins, setup & IPC command registry
│   │   └── main.rs
│   ├── tests/                   # 7 Rust integration & property-based test suites
│   ├── Cargo.toml
│   └── tauri.conf.json
├── tests/
│   └── fixtures/                # Legacy 0.1.0 migration parity fixture (legacy_export_v1_sample.json)
├── GLOSSARY.md
├── LICENSE                      # MIT License
└── package.json                 # Root Tauri CLI & workspace scripts
```
