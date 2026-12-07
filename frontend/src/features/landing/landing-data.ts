export interface InstallerArtifact {
  id: "nsis" | "msi";
  name: string;
  subtitle: string;
  filename: string;
  size: string;
  recommended?: boolean;
  downloadUrl: string;
  sha256: string;
  notes: string;
}

export interface BenchmarkHighlight {
  metric: string;
  before: string;
  after: string;
  gain: string;
  detail: string;
}

export interface CapabilityPanel {
  id: "ledger" | "currency" | "planning" | "backups";
  label: string;
  headline: string;
  summary: string;
  bullets: string[];
}

export const GITHUB_REPO_URL = "https://github.com/Xakuraii/xaku-finance";
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_RELEASE_TAG_URL = `${GITHUB_REPO_URL}/releases/tag/v1.0.0`;

export const WINDOWS_INSTALLERS: InstallerArtifact[] = [
  {
    id: "nsis",
    name: "Windows Installer (.exe)",
    subtitle: "Per-user NSIS setup, no admin elevation required",
    filename: "XakuFinance_1.0.0_x64-setup.exe",
    size: "9.88 MiB",
    recommended: true,
    downloadUrl: `${GITHUB_REPO_URL}/releases/download/v1.0.0/XakuFinance_1.0.0_x64-setup.exe`,
    sha256: "722e0d100c7ef40e5630cda286c7e4c68cde13a7f34ccff90e51b0bd4f0db1c9",
    notes: "Recommended for Windows 10 and Windows 11 (x64). Installs cleanly to your local user profile with bundled WebView2 bootstrapper.",
  },
  {
    id: "msi",
    name: "Windows Package (.msi)",
    subtitle: "Standard Microsoft Installer for managed deployments",
    filename: "XakuFinance_1.0.0_x64_en-US.msi",
    size: "12.82 MiB",
    downloadUrl: `${GITHUB_REPO_URL}/releases/download/v1.0.0/XakuFinance_1.0.0_x64_en-US.msi`,
    sha256: "8538822a97c3df96006f36c08e15f49dc1882452bd91fd386434f27f2bdbfbd8",
    notes: "Standard MSI archive for Windows x64 workstations and silent enterprise deployment.",
  },
];

export const BENCHMARK_HIGHLIGHTS: BenchmarkHighlight[] = [
  {
    metric: "Encrypted cold startup",
    before: "691.99 ms (Django boot)",
    after: "39.74 ms",
    gain: "17.4x faster",
    detail: "Opens embedded SQLCipher vault and validates schema directly with no database daemon.",
  },
  {
    metric: "Account balance listing",
    before: "123.54 ms (pre-opt)",
    after: "0.66 ms",
    gain: "188.3x speedup",
    detail: "Index-only double-entry balance scans across 10,000 ledger transactions.",
  },
  {
    metric: "Net worth snapshot",
    before: "28.52 ms (0.1.0 Python)",
    after: "0.097 ms",
    gain: "294.0x faster",
    detail: "Cache-validated ledger sequence and FX rate hash lookup with zero silent 1:1 mixing.",
  },
  {
    metric: "1,000-row CSV import",
    before: "15.78 s (0.1.0 Python)",
    after: "548.80 ms",
    gain: "28.7x faster",
    detail: "Streaming parsing, duplicate detection, and atomic batch commit in Rust.",
  },
];

export const CAPABILITY_PANELS: CapabilityPanel[] = [
  {
    id: "ledger",
    label: "Double-Entry Ledger",
    headline: "Every account balance is proven by balanced journal postings.",
    summary:
      "Transactions, multi-category splits, transfers, savings allocations, and debt repayments post balanced debits and credits inside SQLite triggers using signed 64-bit minor units.",
    bullets: [
      "Zero floating-point rounding drift using i64 minor units and rust_decimal",
      "SQLite triggers reject unbalanced journal entries and protect historical audit trails",
      "Real-time ledger reconciliation check detects any sum drift across every posting",
    ],
  },
  {
    id: "currency",
    label: "USD, KHR & Custom FX",
    headline: "Built for multi-currency households without hidden conversion errors.",
    summary:
      "Track US Dollars, Cambodian Riel, or custom currencies with 0 to 4 decimal places. Cross-currency transfers record exact exchange spreads and never fall back to silent 1:1 math.",
    bullets: [
      "Native toggle between USD, Dual (USD + KHR), and KHR display modes",
      "Persisted historical FX rates with explicit spread tracking on internal transfers",
      "Separate asset, liability, and FX effects cleanly in historical Net Worth charts",
    ],
  },
  {
    id: "planning",
    label: "Budgets, Savings & Debt",
    headline: "Control daily spending while funding long-term goals and debt payoff.",
    summary:
      "Pair category budgets and positive-only rollover with Safe-to-Spend pacing, earmarked savings capacity checks, emergency fund targets, and principal/interest debt amortization.",
    bullets: [
      "Safe-to-Spend & Daily Allowance account for recurring obligations and savings earmarks",
      "Earmark goals enforce available account capacity so funds cannot be double-counted",
      "Payoff calculator models extra monthly payments, APR schedules, and accrued interest",
    ],
  },
  {
    id: "backups",
    label: "SQLCipher & Portable Backups",
    headline: "256-bit local encryption with zero servers, zero accounts, zero rent.",
    summary:
      "Your vault stays in a single encrypted SQLite database unlocked by Windows Credential Manager. Export portable Argon2id-encrypted ZIP backups to restore safely on any machine.",
    bullets: [
      "AES-256 SQLCipher encryption at rest; zero telemetry or cloud account requirements",
      "Portable backup bundles include SHA-256 verification and atomic rollback on restore",
      "Optional local Argon2id PIN or password lock plus built-in 0.1.0 PostgreSQL importer",
    ],
  },
];
