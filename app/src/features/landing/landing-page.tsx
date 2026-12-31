import React, { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Github,
  Lock,
  PieChart,
  PiggyBank,
  ReceiptText,
  ShieldCheck,
  Terminal,
  Wallet,
} from "lucide-react";
import {
  CAPABILITY_PANELS,
  GITHUB_RELEASE_TAG_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  SECURITY_GUARANTEES,
  STORY_CONTRASTS,
  WINDOWS_INSTALLERS,
} from "./landing-data";
import { LandingHeader } from "./components/landing-header";
import { HeroThreeCanvas } from "./components/hero-three-canvas";
import { BrandLogo } from "@/components/brand-logo";
import { SegmentedControl } from "@/components/ui";
import {
  CashFlowForecastChart,
  FinancialDonutChart,
  FinancialLineAreaChart,
  KpiSparkline,
  WaterfallChart,
  formatChartValue,
} from "@/components/charts";
import { CurrencyDisplayMode } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
} else {
  gsap.registerPlugin(useGSAP);
}

const SAMPLE_FX_RATE = 4100;

const SAMPLE_NET_WORTH_LABELS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan (Est)"];
const SAMPLE_ACTUAL_NET_WORTH = [9400, 10150, 10890, 11420, 12180, 12850, null];
const SAMPLE_PROJECTED_NET_WORTH = [null, null, null, null, null, 12850, 13620];

const SAMPLE_CASHFLOW_PERIODS = [
  { label: "Jul", income: 3820, expense: 2390, net: 1430 },
  { label: "Aug", income: 3940, expense: 2150, net: 1790 },
  { label: "Sep", income: 4050, expense: 2620, net: 1430 },
  { label: "Oct", income: 4120, expense: 2290, net: 1830 },
  { label: "Nov", income: 4210, expense: 2480, net: 1730 },
  { label: "Dec", income: 4460, expense: 2340, net: 2120 },
];

const SAMPLE_EXPENSE_SLICES = [
  {
    key: "housing",
    label: "Housing & Utilities",
    value: 920,
    percentage: 39.3,
    displayValue: "$920.00",
    color: "var(--chart-1)",
  },
  {
    key: "groceries",
    label: "Groceries & Dining",
    value: 640,
    percentage: 27.4,
    displayValue: "$640.00",
    color: "var(--chart-2)",
  },
  {
    key: "transport",
    label: "Transit & Fuel",
    value: 410,
    percentage: 17.5,
    displayValue: "$410.00",
    color: "var(--chart-3)",
  },
  {
    key: "subs",
    label: "Subscriptions",
    value: 370,
    percentage: 15.8,
    displayValue: "$370.00",
    color: "var(--chart-4)",
  },
];

const SAMPLE_WATERFALL_STEPS = [
  { key: "liquid", label: "Liquid Cash", value: 4280, kind: "start" as const, color: "var(--chart-1)" },
  { key: "bills", label: "Fixed Bills", value: -1620, kind: "delta" as const, color: "var(--chart-expense)" },
  { key: "earmarks", label: "Goal Earmarks", value: -1808, kind: "delta" as const, color: "var(--chart-4)" },
  { key: "safe", label: "Safe-to-Spend", value: 852, kind: "total" as const, color: "var(--chart-income)" },
];

const HERO_SPARK_KPIS = [
  {
    label: "Sample Net Worth",
    usd: 12850,
    delta: "+36.7%",
    tone: "positive" as const,
    values: [9400, 10150, 10890, 11420, 12180, 12850],
  },
  {
    label: "Monthly Inflows",
    usd: 4460,
    delta: "+16.8%",
    tone: "accent" as const,
    values: [3820, 3940, 4050, 4120, 4210, 4460],
  },
  {
    label: "Monthly Outflows",
    usd: 2340,
    delta: "-5.6%",
    tone: "negative" as const,
    values: [2390, 2150, 2620, 2290, 2480, 2340],
  },
  {
    label: "Safe-to-Spend",
    usd: 852,
    dailyUsd: 28.4,
    tone: "info" as const,
    values: [640, 710, 680, 790, 815, 852],
  },
];

const REAL_WORKFLOWS = [
  {
    icon: Wallet,
    title: "Money by real location",
    detail:
      "Track phone bank apps (ABA, Wing), physical cards, manual cash, and custom storage labels separately in USD and KHR.",
  },
  {
    icon: ReceiptText,
    title: "Clean splits & revision history",
    detail:
      "Expand split receipts inline with item notes, inspect before-and-after edits, and get strict warnings before deleting completed entries.",
  },
  {
    icon: PieChart,
    title: "Daily to yearly budgets",
    detail:
      "Set daily, weekly, monthly, yearly, or custom trip limits with optional automatic repeat and positive-only rollover.",
  },
  {
    icon: PiggyBank,
    title: "Piggy Bank, Promise & Bank Savings",
    detail:
      "Track cash piggy banks, shared-account promises, and bank savings with automatic fee percentages and lost-cash recording.",
  },
  {
    icon: ArrowLeftRight,
    title: "Two-way Borrow & Lend",
    detail:
      "Track money you borrowed and money friends owe you with a 0% friendly default, plus real cash-in return tracking.",
  },
  {
    icon: BookOpen,
    title: "Built-in English & Khmer guide",
    detail:
      "Searchable tab-by-tab documentation inside the app, rendered natively with Kantumruy Pro for Khmer reading.",
  },
];

const CURRENCY_SWITCH_OPTIONS: Array<{ value: CurrencyDisplayMode; label: string }> = [
  { value: "USD", label: "USD ($)" },
  { value: "BOTH", label: "Dual" },
  { value: "KHR", label: "KHR (៛)" },
];

export const LandingPage: React.FC = () => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedCapability, setSelectedCapability] =
    useState<(typeof CAPABILITY_PANELS)[number]["id"]>("ledger");
  const [selectedInstallerId, setSelectedInstallerId] = useState<"nsis" | "msi">("nsis");
  const [sampleCurrencyMode, setSampleCurrencyMode] = useState<CurrencyDisplayMode>("USD");
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);

  const activePanel =
    CAPABILITY_PANELS.find((p) => p.id === selectedCapability) ?? CAPABILITY_PANELS[0];
  const activeInstaller =
    WINDOWS_INSTALLERS.find((i) => i.id === selectedInstallerId) ?? WINDOWS_INSTALLERS[0];

  const localizedNetWorthLabels = useMemo(
    () => SAMPLE_NET_WORTH_LABELS.map((lbl) => t(lbl)),
    [t]
  );

  const localizedCashFlowPeriods = useMemo(
    () => SAMPLE_CASHFLOW_PERIODS.map((p) => ({ ...p, label: t(p.label) })),
    [t]
  );

  const localizedExpenseSlices = useMemo(
    () =>
      SAMPLE_EXPENSE_SLICES.map((s) => ({
        ...s,
        label: t(s.label),
        displayValue: formatChartValue(s.value, "USD", sampleCurrencyMode, SAMPLE_FX_RATE),
      })),
    [sampleCurrencyMode, t]
  );

  const localizedWaterfallSteps = useMemo(
    () => SAMPLE_WATERFALL_STEPS.map((s) => ({ ...s, label: t(s.label) })),
    [t]
  );

  const localizedCurrencyOptions = useMemo(
    () => CURRENCY_SWITCH_OPTIONS.map((opt) => ({ ...opt, label: t(opt.label) })),
    [t]
  );

  useGSAP(
    () => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".hero-entrance", {
          y: 16,
          opacity: 0,
          duration: 0.65,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  const handleCopySha = () => {
    void navigator.clipboard?.writeText(activeInstaller.sha256);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  return (
    <div
      ref={containerRef}
      className="landing-page min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased overflow-x-clip"
    >
      <LandingHeader />

      <main>
        {/* Hero — Open Editorial Split with Dedicated 3D Stage */}
        <section className="relative border-b border-[var(--border-subtle)] pt-12 pb-12 lg:pt-16 lg:pb-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="hero-entrance inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
                  <span className="inline-block h-2 w-2 rounded-full bg-[var(--positive)]" />
                  <span>{t("Offline desktop vault for Windows, USD and KHR")}</span>
                </div>

                <h1 className="hero-entrance font-display text-[2.5rem] sm:text-[3.25rem] lg:text-[3.75rem] font-extrabold tracking-[-0.03em] text-[var(--text)] leading-[1.03] max-w-[16ch]">
                  {t("Master your money. Own your financial future.")}
                </h1>

                <p className="hero-entrance max-w-[54ch] text-base sm:text-[17px] text-[var(--text-secondary)] leading-relaxed">
                  {t(
                    "Track bank apps, physical cards, cash in hand, friendly loans, and savings goals inside one encrypted local ledger powered by Rust and SQLCipher."
                  )}
                </p>

                <div className="hero-entrance flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={activeInstaller.downloadUrl}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F0B90B] px-6 text-sm font-semibold text-[#0B0E11] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#F5C52B] active:scale-[0.97]"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{t("Download for Windows (v1.0.0)")}</span>
                  </a>

                  <a
                    href="#analytics"
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-transparent px-5 text-sm font-medium text-[var(--text)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[var(--surface)] hover:border-[var(--border-strong)] active:scale-[0.97]"
                  >
                    <span>{t("Try live preview")}</span>
                  </a>

                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                  >
                    <Github className="w-4 h-4 shrink-0" />
                    <span>{t("Source")}</span>
                  </a>
                </div>
              </div>

              {/* Dedicated 3D Sculpture Stage — never overlaps headline text */}
              <div className="hero-entrance lg:col-span-5 relative h-[300px] sm:h-[360px] lg:h-[420px] rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 42%, rgba(240,185,11,0.10) 0%, transparent 62%)",
                  }}
                />
                <HeroThreeCanvas />
                <div className="pointer-events-none absolute bottom-4 left-5 right-5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)]" />
                    {t("AES-256 SQLCipher")}
                  </span>
                  <span className="font-tabular">{t("Zero cloud servers")}</span>
                </div>
              </div>
            </div>

            {/* Clean Open Hairline Telemetry Strip (no boxed card clutter) */}
            <div className="hero-entrance grid grid-cols-2 lg:grid-cols-4 gap-y-8 border-t border-[var(--border-subtle)] pt-8 lg:divide-x lg:divide-[var(--border-subtle)]">
              {HERO_SPARK_KPIS.map((kpi, idx) => (
                <div
                  key={kpi.label}
                  className={cn(
                    "space-y-2",
                    idx === 0 ? "lg:pr-7" : idx === 3 ? "lg:pl-7" : "lg:px-7"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">{t(kpi.label)}</span>
                    <span
                      className={cn(
                        "font-tabular text-[11px] font-semibold",
                        kpi.tone === "negative"
                          ? "text-[var(--negative)]"
                          : kpi.tone === "accent"
                          ? "text-[var(--accent-text)]"
                          : "text-[var(--positive)]"
                      )}
                    >
                      {"dailyUsd" in kpi && typeof kpi.dailyUsd === "number"
                        ? `+${formatChartValue(kpi.dailyUsd, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}/d`
                        : kpi.delta}
                    </span>
                  </div>
                  <div>
                    <div className="font-tabular text-2xl font-bold tracking-tight text-[var(--text)]">
                      {formatChartValue(kpi.usd, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}
                    </div>
                    {sampleCurrencyMode === "BOTH" && (
                      <div className="font-tabular text-xs text-[var(--text-muted)] mt-0.5">
                        {formatChartValue(kpi.usd, "USD", "KHR", SAMPLE_FX_RATE)}
                      </div>
                    )}
                  </div>
                  <KpiSparkline
                    values={kpi.values}
                    tone={kpi.tone}
                    height={30}
                    ariaLabel={t("{label} sample sparkline", { label: t(kpi.label) })}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live Interactive Analytics Showcase — Flagship Open Workspace */}
        <section
          id="analytics"
          className="py-20 lg:py-24 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-xl space-y-3">
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1]">
                  {t("See your cash flow clearly in dollars and riel")}
                </h2>
                <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                  {t(
                    "Switch currencies or click cash flow totals below. Every chart runs directly off balanced journal postings inside the desktop app."
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {t("Sample data")}
                </span>
                <SegmentedControl
                  ariaLabel={t("Showcase currency display mode")}
                  options={localizedCurrencyOptions}
                  value={sampleCurrencyMode}
                  onChange={setSampleCurrencyMode}
                  size="sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Full-width primary Net Worth canvas */}
              <div className="lg:col-span-12 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[var(--text)]">
                      {t("Net Worth History & Estimate")}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {t("Monthly snapshots over volume bars with dashed continuation")}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-tabular text-xl font-bold text-[var(--text)]">
                      {formatChartValue(12850, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}
                    </div>
                    {sampleCurrencyMode === "BOTH" && (
                      <div className="font-tabular text-xs text-[var(--text-muted)]">
                        {formatChartValue(12850, "USD", "KHR", SAMPLE_FX_RATE)}
                      </div>
                    )}
                  </div>
                </div>
                <FinancialLineAreaChart
                  labels={localizedNetWorthLabels}
                  series={[
                    {
                      key: "actual",
                      label: t("Actual Net Worth"),
                      color: "var(--chart-1)",
                      areaFill: true,
                      values: SAMPLE_ACTUAL_NET_WORTH,
                    },
                    {
                      key: "projected",
                      label: t("Estimated Continuation"),
                      color: "var(--chart-income)",
                      dashed: true,
                      values: SAMPLE_PROJECTED_NET_WORTH,
                    },
                  ]}
                  showBackdropBars
                  currency="USD"
                  currencyMode={sampleCurrencyMode}
                  usdToKhrRate={SAMPLE_FX_RATE}
                  height={240}
                  ariaLabel={t("Sample net worth history and estimated continuation chart")}
                  formatLabel={(raw) => raw}
                />
              </div>

              {/* Asymmetric Cash Flow (7) + Expense Donut (5) */}
              <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--text)]">
                    {t("Cash Flow Period Breakdown")}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {t("Switch between income, expenses, and net cash flow")}
                  </p>
                </div>
                <CashFlowForecastChart
                  data={localizedCashFlowPeriods}
                  totalIncome={24600}
                  totalExpense={14270}
                  netCashFlow={10330}
                  currency="USD"
                  currencyMode={sampleCurrencyMode}
                  usdToKhrRate={SAMPLE_FX_RATE}
                  height={224}
                  ariaLabel={t("Sample interactive cash flow period chart")}
                />
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--text)]">
                    {t("Spending Breakdown Composition")}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {t("Hover a slice or row to highlight that category")}
                  </p>
                </div>
                <div className="flex justify-center">
                  <FinancialDonutChart
                    items={localizedExpenseSlices}
                    centerTitle={t("Monthly Total")}
                    centerValue={formatChartValue(2340, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}
                    centerSubtext={
                      sampleCurrencyMode === "BOTH"
                        ? formatChartValue(2340, "USD", "KHR", SAMPLE_FX_RATE)
                        : t("4 categories")
                    }
                    highlightedKey={highlightedCategory}
                    onHighlightKey={setHighlightedCategory}
                    size={168}
                    ariaLabel={t("Sample spending composition donut chart")}
                  />
                </div>
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {localizedExpenseSlices.map((slice) => {
                    const active = highlightedCategory === slice.key;
                    return (
                      <button
                        key={slice.key}
                        type="button"
                        onMouseEnter={() => setHighlightedCategory(slice.key)}
                        onMouseLeave={() => setHighlightedCategory(null)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 py-2.5 px-1 text-xs transition-colors cursor-pointer text-left",
                          active ? "text-[var(--text)]" : "text-[var(--text-secondary)]"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "h-2 w-2 rounded-full shrink-0 transition-transform duration-150",
                              active && "scale-125"
                            )}
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className={cn("truncate", active && "font-semibold")}>
                            {slice.label}
                          </span>
                        </span>
                        <span className="text-right shrink-0">
                          <span className="font-tabular font-semibold text-[var(--text)]">
                            {slice.displayValue}
                            <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">
                              {slice.percentage.toFixed(0)}%
                            </span>
                          </span>
                          {sampleCurrencyMode === "BOTH" && (
                            <span className="block font-tabular text-[10px] text-[var(--text-muted)]">
                              {formatChartValue(slice.value, "USD", "KHR", SAMPLE_FX_RATE)}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean full-width Safe-to-Spend Waterfall */}
              <div className="lg:col-span-12 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[var(--text)]">
                      {t("Safe-to-Spend Waterfall Bridge")}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {t("Subtracts upcoming bills and goal earmarks before showing what is left to spend")}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-tabular text-sm font-semibold text-[var(--positive)]">
                      {formatChartValue(852, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)} {t("available")}
                    </span>
                    {sampleCurrencyMode === "BOTH" && (
                      <span className="block font-tabular text-[11px] text-[var(--text-muted)]">
                        {formatChartValue(852, "USD", "KHR", SAMPLE_FX_RATE)}
                      </span>
                    )}
                  </div>
                </div>
                <WaterfallChart
                  steps={localizedWaterfallSteps}
                  currency="USD"
                  currencyMode={sampleCurrencyMode}
                  usdToKhrRate={SAMPLE_FX_RATE}
                  height={200}
                  ariaLabel={t("Sample safe to spend waterfall calculation chart")}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Built for Real Daily Money — Open 2-column Hairline Grid */}
        <section className="py-20 lg:py-24 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-12">
            <div className="max-w-xl space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1]">
                {t("Built around how you actually keep and share money")}
              </h2>
              <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                {t(
                  "No bank-linking guesswork or forced loan jargon. Every screen matches real everyday habits."
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10 border-t border-[var(--border-subtle)] pt-10">
              {REAL_WORKFLOWS.map((wf) => {
                const Icon = wf.icon;
                return (
                  <div key={wf.title} className="space-y-3">
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-text)]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-[15px] font-semibold text-[var(--text)]">
                      {t(wf.title)}
                    </h3>
                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                      {t(wf.detail)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Why Local-First — Clean Editorial Contrast Ledger */}
        <section id="architecture" className="py-20 lg:py-24 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-10">
            <div className="max-w-xl space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1]">
                {t("Built to replace subscriptions and fragile spreadsheets")}
              </h2>
            </div>

            <div className="border-t border-[var(--border)] divide-y divide-[var(--border-subtle)]">
              {STORY_CONTRASTS.map((item) => (
                <div
                  key={item.problemTitle}
                  className="grid grid-cols-1 md:grid-cols-12 gap-6 py-8 items-start"
                >
                  <div className="md:col-span-5 space-y-1.5">
                    <h3 className="text-[15px] font-semibold text-[var(--text-muted)]">
                      {t(item.problemTitle)}
                    </h3>
                    <p className="text-sm text-[var(--text-muted)]/90 leading-relaxed">
                      {t(item.problemCopy)}
                    </p>
                  </div>
                  <div className="md:col-span-7 md:pl-10 space-y-1.5 md:border-l md:border-[var(--border-subtle)]">
                    <h3 className="text-[15px] font-semibold text-[var(--text)] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0" />
                      <span>{t(item.solutionTitle)}</span>
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed pl-6">
                      {t(item.solutionCopy)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Core Capabilities — Interactive Proof Ledger */}
        <section id="capabilities" className="py-20 lg:py-24 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1] max-w-lg">
                {t("Every guarantee proven in code")}
              </h2>

              <div
                role="tablist"
                aria-label={t("XakuFinance core capabilities")}
                className="flex flex-wrap gap-2"
              >
                {CAPABILITY_PANELS.map((panel) => {
                  const selected = panel.id === selectedCapability;
                  return (
                    <button
                      key={panel.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedCapability(panel.id)}
                      className={cn(
                        "rounded-full border px-4 py-1.5 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer",
                        selected
                          ? "border-[#F0B90B] bg-[#F0B90B] text-[#0B0E11]"
                          : "border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                      )}
                    >
                      {t(panel.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              role="tabpanel"
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 border-t border-[var(--border)] pt-10 items-start"
            >
              <div className="lg:col-span-6 space-y-5">
                <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.02em] text-[var(--text)] leading-[1.2]">
                  {t(activePanel.headline)}
                </h3>
                <p className="text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed">
                  {t(activePanel.summary)}
                </p>
                <ul className="space-y-3 pt-1">
                  {activePanel.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-1" />
                      <span>{t(bullet)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                <div className="px-5 py-3.5 text-xs font-semibold text-[var(--text)] border-b border-[var(--border-subtle)] bg-[var(--surface-raised)]">
                  {t(activePanel.proofTitle)}
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {activePanel.proofRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs sm:text-[13px]"
                    >
                      <span className="text-[var(--text-muted)]">{t(row.label)}</span>
                      <span
                        className={cn(
                          "font-tabular font-semibold text-right",
                          row.tone === "positive"
                            ? "text-[var(--positive)]"
                            : row.tone === "accent"
                            ? "text-[var(--accent-text)]"
                            : "text-[var(--text)]"
                        )}
                      >
                        {t(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Local Custody */}
        <section
          id="security"
          aria-labelledby="security-heading"
          className="py-20 lg:py-24 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-5">
              <h2
                id="security-heading"
                className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1]"
              >
                {t("Your financial life stays on your computer")}
              </h2>
              <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                {t(
                  "Encrypted on disk with SQLCipher 4 and unlocked by Windows Credential Manager. No accounts, no telemetry, no remote servers."
                )}
              </p>
              <div className="pt-2 flex items-start gap-3 text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
                <Lock className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {t(
                    "Zero outbound telemetry, analytics beacons, or external asset CDNs. All fonts, icons, and ledger queries execute strictly offline."
                  )}
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-8">
              {SECURITY_GUARANTEES.map((item) => (
                <article
                  key={item.title}
                  className="space-y-2 border-t border-[var(--border)] pt-5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <ShieldCheck className="w-4 h-4 text-[var(--positive)] shrink-0" aria-hidden="true" />
                    <span className="font-medium text-[var(--accent-text)]">
                      {t(item.badge)}
                    </span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-[var(--text)]">
                    {t(item.title)}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed">
                    {t(item.detail)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Download & Installer Verification */}
        <section id="download" className="py-20 lg:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-5">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text)] leading-[1.1]">
                {t("Download XakuFinance for Windows")}
              </h2>
              <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                {t(
                  "Open-source v1.0.0 release. Fresh installs start with a clean private vault separate from development data."
                )}
              </p>

              <div className="space-y-2 pt-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                  <Terminal className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  {t("Verify checksum with PowerShell")}
                </div>
                <pre className="whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-sunken)] border border-[var(--border)] px-4 py-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Get-FileHash .\{activeInstaller.filename} -Algorithm SHA256
                </pre>
              </div>

              <div className="flex flex-wrap gap-4 text-xs pt-1">
                <a
                  href={GITHUB_RELEASE_TAG_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-text)] hover:underline"
                >
                  <span>{t("Release Notes v1.0.0")}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:underline"
                >
                  <span>{t("All GitHub Releases")}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WINDOWS_INSTALLERS.map((art) => {
                  const active = art.id === selectedInstallerId;
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => setSelectedInstallerId(art.id)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-xl border p-4 text-left transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer",
                        active
                          ? "border-[#F0B90B] bg-[var(--accent-soft)]"
                          : "border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text)]">
                          {t(art.name)}
                        </span>
                        <span className="text-[11px] font-tabular text-[var(--text-muted)]">
                          {art.size}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                        {t(art.subtitle)}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
                <div className="space-y-1 text-xs">
                  <div className="font-mono font-semibold text-[var(--text)]">
                    {activeInstaller.filename}
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    {t(activeInstaller.notes)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 text-[11px]">
                  <span className="font-mono text-[var(--text-muted)] truncate">
                    SHA-256: {activeInstaller.sha256}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySha}
                    aria-label={t("Copy SHA-256 checksum")}
                    className="inline-flex items-center gap-1 shrink-0 font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    {copiedSha ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{t("Copied")}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t("Copy")}</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={activeInstaller.downloadUrl}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F0B90B] text-sm font-semibold text-[#0B0E11] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#F5C52B] active:scale-[0.98]"
                >
                  <Download className="w-4 h-4" />
                  <span>{t("Download {filename}", { filename: activeInstaller.filename })}</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-sunken)] py-10">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2.5">
            <BrandLogo iconOnly iconClassName="w-6 h-6" />
            <div>
              <div className="font-display font-bold text-[var(--text)]">
                XakuFinance v1.0.0
              </div>
              <div>{t("Local-first encrypted personal finance for Windows.")}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#analytics" className="hover:text-[var(--text)] transition-colors">
              {t("Analytics")}
            </a>
            <a href="#architecture" className="hover:text-[var(--text)] transition-colors">
              {t("Architecture")}
            </a>
            <a href="#capabilities" className="hover:text-[var(--text)] transition-colors">
              {t("Capabilities")}
            </a>
            <a href="#security" className="hover:text-[var(--text)] transition-colors">
              {t("Security")}
            </a>
            <a href="#download" className="hover:text-[var(--text)] transition-colors">
              {t("Download")}
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text)] transition-colors inline-flex items-center gap-1"
            >
              <Github className="w-3.5 h-3.5" />
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
