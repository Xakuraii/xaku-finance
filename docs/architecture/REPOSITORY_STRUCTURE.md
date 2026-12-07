# Repository Structure — XakuFinance 1.0.0

```text
XakuFinance/
├── .github/
│   └── workflows/               # CI quality gates and Windows release workflows
├── benchmarks/
│   └── baseline_v0_1_0.py       # Preserved 0.1.0 reference benchmark script
├── docs/
│   ├── adr/                     # Architecture Decision Records (0001–0007)
│   ├── api/                     # IPC_SPECIFICATION.md (112 commands) + legacy OpenAPI reference
│   ├── architecture/            # ARCHITECTURE.md, DATABASE.md, ACCOUNTING_RULES.md, DESIGN_SYSTEM.md, SECURITY.md
│   ├── reports/                 # Historical milestone & phase reports
│   ├── specifications/          # SRS, FEATURE_MATRIX, ACCEPTANCE_CRITERIA, TESTING, RISKS
│   ├── BACKUP_AND_RESTORE.md    # Encrypted portable zip backup & restore architecture
│   ├── CHANGELOG.md             # Release & migration history
│   ├── FEATURE_PARITY.md        # 0.1.0 -> 1.0.0 parity matrix & resolved defect register
│   ├── MIGRATION_GUIDE.md       # Legacy 0.1.0 JSON -> 1.0.0 SQLCipher guide
│   ├── PERFORMANCE.md           # Baseline vs optimized 1.0.0 benchmarks (1k–1M)
│   ├── PERFORMANCE_BASELINE_0.1.0.md
│   ├── PRIVACY.md               # Local-first privacy & zero-telemetry guarantees
│   ├── README.md                # Documentation index
│   ├── RELEASE_GUIDE.md         # Windows build & release runbook
│   ├── ROADMAP.md               # Delivery roadmap & v1.0.0 status
│   └── TROUBLESHOOTING.md       # Build & runtime diagnostics
├── frontend/
│   ├── public/                  # Static offline assets (/XakuFinance.svg, /theme-init.js)
│   ├── src/
│   │   ├── app/                 # Router (React.lazy routes) & QueryClient providers
│   │   ├── components/          # Accessible shared UI primitives & ErrorBoundary
│   │   ├── features/            # Domain modules (accounts, analytics, backup, budgets, dashboard, debts, emergency-fund, imports, migration, notifications, privacy, savings, settings, transactions, transfers, welcome)
│   │   ├── lib/                 # ipcInvoke bridge, workspace context, exact minor-unit money formatting
│   │   └── styles/              # Tailwind CSS v4 tokens (#0B0E11 obsidian & #F0B90B gold)
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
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
