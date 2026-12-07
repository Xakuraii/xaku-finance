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
  reductionPercent: number;
  detail: string;
}

export interface CapabilityPanel {
  id: "ledger" | "currency" | "planning" | "backups";
  label: string;
  shortTag: string;
  headline: string;
  summary: string;
  bullets: string[];
  proofTitle: string;
  proofRows: { label: string; value: string; tone?: "positive" | "accent" | "muted" }[];
}

export interface StoryContrast {
  problemTitle: string;
  problemCopy: string;
  solutionTitle: string;
  solutionCopy: string;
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
    notes:
      "Recommended for Windows 10 and Windows 11 (x64). Installs cleanly to your user profile and includes the WebView2 runtime bootstrapper.",
  },
  {
    id: "msi",
    name: "Windows Package (.msi)",
    subtitle: "Standard Microsoft Installer for managed deployments",
    filename: "XakuFinance_1.0.0_x64_en-US.msi",
    size: "12.82 MiB",
    downloadUrl: `${GITHUB_REPO_URL}/releases/download/v1.0.0/XakuFinance_1.0.0_x64_en-US.msi`,
    sha256: "8538822a97c3df96006f36c08e15f49dc1882452bd91fd386434f27f2bdbfbd8",
    notes:
      "Standard MSI archive for Windows x64 workstations, automated provisioning, or manual verification.",
  },
];

export const STORY_CONTRASTS: StoryContrast[] = [
  {
    problemTitle: "Small untracked expenses drain the month",
    problemCopy:
      "Coffee, impulse buys, and scattered transfers blend together until your balance drops faster than expected.",
    solutionTitle: "Daily Safe-to-Spend & necessity tagging",
    solutionCopy:
      "Separate essential bills from lifestyle spending and see your exact safe daily budget after recurring bills and savings earmarks.",
  },
  {
    problemTitle: "Cloud finance apps sell access or require logins",
    problemCopy:
      "Monthly subscriptions, forced accounts, and third-party syncing put sensitive income and spending records on external servers.",
    solutionTitle: "Local SQLCipher vault with zero servers",
    solutionCopy:
      "Opens directly to your personal dashboard with AES-256 SQLCipher encryption protected locally by Windows Credential Manager.",
  },
  {
    problemTitle: "Multi-currency USD and KHR math breaks",
    problemCopy:
      "Rounding bugs, silent 1:1 currency mixing, and weak Riel formatting distort net worth when spending across two currencies.",
    solutionTitle: "Integer minor units & explicit FX spreads",
    solutionCopy:
      "Stores USD (2 decimals) and KHR (0 decimals) as exact signed 64-bit integers with persisted FX rates and zero floating-point drift.",
  },
];

export const BENCHMARK_HIGHLIGHTS: BenchmarkHighlight[] = [
  {
    metric: "Encrypted cold startup",
    before: "691.99 ms (0.1.0 Django boot)",
    after: "39.74 ms",
    gain: "17.4x faster",
    reductionPercent: 94,
    detail:
      "Opens embedded SQLCipher vault and runs schema migrations directly with zero database server startup.",
  },
  {
    metric: "Account balance listing",
    before: "123.54 ms (pre-optimization)",
    after: "0.66 ms",
    gain: "188.3x speedup",
    reductionPercent: 99,
    detail: "Index-only double-entry balance scans across 10,000 encrypted ledger transactions.",
  },
  {
    metric: "Net worth snapshot",
    before: "28.52 ms (0.1.0 Python)",
    after: "0.097 ms",
    gain: "294.0x faster",
    reductionPercent: 99,
    detail:
      "Cache-validated ledger sequence and FX rate hash lookup separating asset growth from currency movement.",
  },
  {
    metric: "1,000-row CSV import",
    before: "15,776.84 ms (0.1.0 Python)",
    after: "548.80 ms",
    gain: "28.7x faster",
    reductionPercent: 96,
    detail: "Streaming parsing, currency symbol handling, duplicate detection, and atomic batch commit in Rust.",
  },
];

export const CAPABILITY_PANELS: CapabilityPanel[] = [
  {
    id: "ledger",
    label: "Double-Entry Ledger",
    shortTag: "Accounting Core",
    headline: "Every account balance is proven by balanced journal postings.",
    summary:
      "Expenses, income, multi-category splits, internal transfers, savings allocations, and debt repayments post balanced debits and credits inside SQLite triggers.",
    bullets: [
      "Zero floating-point rounding drift using signed i64 minor units and rust_decimal",
      "SQLite immutability triggers prevent silent tampering and preserve audit revisions",
      "One-click ledger reconciliation verifies zero-sum balance across every posting",
    ],
    proofTitle: "Ledger Posting Guardrail",
    proofRows: [
      { label: "Debit: ABA Checking", value: "-4250 minor (-$42.50)" },
      { label: "Credit: Groceries (Essential)", value: "+3400 minor (+$34.00)", tone: "positive" },
      { label: "Credit: Household (Important)", value: "+850 minor (+$8.50)", tone: "positive" },
      { label: "Per-currency invariant", value: "SUM = 0 (enforced)", tone: "accent" },
    ],
  },
  {
    id: "currency",
    label: "USD, KHR & Custom FX",
    shortTag: "Multi-Currency",
    headline: "Designed for dual-currency cash flow without hidden conversion math.",
    summary:
      "Track US Dollars, Cambodian Riel, or custom currencies with 0 to 4 decimal places. Cross-currency transfers record exact exchange spreads and never fall back to 1:1 assumptions.",
    bullets: [
      "Instant header switcher across USD, Dual (USD + KHR), and KHR readouts",
      "Persisted historical exchange rates stored locally for accurate net worth charts",
      "Separates real savings progress from exchange-rate fluctuation (fx_effect_minor)",
    ],
    proofTitle: "Cross-Currency Integrity",
    proofRows: [
      { label: "USD precision", value: "2 decimal places (cents)" },
      { label: "KHR precision", value: "0 decimal places (integer Riel)" },
      { label: "Transfer spread", value: "Explicit conversion fee category", tone: "accent" },
      { label: "Silent 1:1 mixing", value: "Blocked at domain layer", tone: "positive" },
    ],
  },
  {
    id: "planning",
    label: "Budgets, Savings & Debt",
    shortTag: "Money Control",
    headline: "Control daily spending while guarding savings and debt payoff.",
    summary:
      "Combine category budgets and positive-only rollover with live Safe-to-Spend pacing, earmarked savings capacity checks, Emergency Fund runway tracking, and APR payoff schedules.",
    bullets: [
      "Safe-to-Spend & Daily Allowance factor recurring bills and savings earmarks",
      "Earmark goals block over-allocation so saved money cannot be spent twice",
      "Debt tracker splits principal, interest, and fees with payoff projection timelines",
    ],
    proofTitle: "Spendable Capacity Formula",
    proofRows: [
      { label: "Liquid Checking Balance", value: "$1,480.50" },
      { label: "Earmarked Emergency Savings", value: "-$900.00" },
      { label: "Upcoming Recurring Bills", value: "-$120.00" },
      { label: "Safe-to-Spend Balance", value: "$460.50 available", tone: "positive" },
    ],
  },
  {
    id: "backups",
    label: "SQLCipher & Portable Backups",
    shortTag: "Local Privacy",
    headline: "256-bit local encryption with zero servers, zero accounts, zero rent.",
    summary:
      "Your entire ledger resides in a single SQLCipher-encrypted database unlocked by Windows Credential Manager, paired with Argon2id-encrypted portable .zip backups for cross-device recovery.",
    bullets: [
      "AES-256 SQLCipher encryption at rest with strict offline CSP and zero telemetry",
      "Portable backup .zip bundles include SHA-256 verification and atomic restore rollback",
      "Built-in 0.1.0 PostgreSQL JSON importer and optional Argon2id PIN/password App Lock",
    ],
    proofTitle: "Backup Bundle Manifest (xakufinance-backup-v1)",
    proofRows: [
      { label: "Database cipher", value: "SQLCipher 4 (AES-256-CBC)" },
      { label: "Archive key derivation", value: "Argon2id passphrase rekeying" },
      { label: "Integrity check", value: "SHA-256 + pre-restore safety copy", tone: "positive" },
      { label: "Telemetry / Cloud sync", value: "0 external requests", tone: "accent" },
    ],
  },
];
