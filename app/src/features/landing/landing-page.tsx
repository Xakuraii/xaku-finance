import React, { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Github,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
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
    delta: "+$28.40 / d",
    tone: "info" as const,
    values: [640, 710, 680, 790, 815, 852],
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
        // Choreographed Hero Entrance
        gsap.from(".hero-stagger", {
          y: 22,
          opacity: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });

        // Scroll-triggered section reveals
        gsap.utils.toArray<HTMLElement>(".scroll-reveal").forEach((el) => {
          gsap.from(el, {
            y: 24,
            opacity: 0,
            duration: 0.65,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          });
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
        {/* Hero Section with Interactive Three.js Architectural Vault Backdrop */}
        <section className="relative overflow-hidden border-b border-[var(--border-subtle)] pt-14 pb-16 lg:pt-20 lg:pb-24">
          <HeroThreeCanvas />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-8 space-y-5">
                <div className="hero-stagger inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-text)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t("Local-First Double-Entry Accounting · Windows Desktop")}</span>
                </div>

                <h1 className="hero-stagger font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[var(--text)] leading-[1.06]">
                  {t("Master your money. Own your financial future.")}
                </h1>

                <p className="hero-stagger max-w-2xl text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                  {t(
                    "A self-contained personal finance desktop vault powered by Rust and SQLCipher. Track multi-currency USD & KHR accounts in exact integer minor units, plan budgets with Safe-to-Spend pacing, and keep 100% of your financial ledger on your own hardware."
                  )}
                </p>

                <div className="hero-stagger flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={activeInstaller.downloadUrl}
                    className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[#F0B90B] px-5 text-sm font-semibold text-[#0B0E11] hover:bg-[#F5C52B] transition-colors shadow-xs"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{t("Download for Windows (v1.0.0)")}</span>
                  </a>

                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors"
                  >
                    <Github className="w-4 h-4 shrink-0" />
                    <span>{t("Explore Source")}</span>
                  </a>

                  <a
                    href="#analytics"
                    className="inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
                  >
                    <span>{t("See Analytics Showcase")}</span>
                  </a>
                </div>
              </div>

              <div className="hero-stagger lg:col-span-4 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)]/95 p-4 sm:p-5 space-y-3 shadow-[var(--shadow-sm)]">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Architecture at a Glance")}
                </div>
                <ul className="space-y-2.5 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>{t("Integer minor-unit Rust ledger — zero floating-point drift")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>{t("SQLCipher encrypted local storage + OS credential custody")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>{t("Native USD & KHR workspaces with explicit FX rates")}</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Animated Sparkline KPI Telemetry Strip */}
            <div className="hero-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {HERO_SPARK_KPIS.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)]/92 p-4 space-y-2 shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-[var(--text-muted)]">{t(kpi.label)}</span>
                    <span
                      className={cn(
                        "font-mono font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)]",
                        kpi.tone === "negative"
                          ? "bg-[var(--negative-bg)] text-[var(--negative)]"
                          : kpi.tone === "accent"
                          ? "bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                          : "bg-[var(--positive-bg)] text-[var(--positive)]"
                      )}
                    >
                      {kpi.delta}
                    </span>
                  </div>
                  <div className="font-tabular text-lg font-bold text-[var(--text)]">
                    {formatChartValue(kpi.usd, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}
                  </div>
                  <KpiSparkline
                    values={kpi.values}
                    tone={kpi.tone}
                    height={32}
                    ariaLabel={t("{label} sample sparkline", { label: t(kpi.label) })}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture & Editorial Story Contrast */}
        <section id="architecture" className="py-16 lg:py-20 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="scroll-reveal max-w-2xl space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                {t("Why Local-First Double-Entry")}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                {t("Engineered to eliminate subscription clutter and spreadsheet drift")}
              </h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {t(
                  "Instead of sync brittle bank scrapers or fragile spreadsheets, XakuFinance anchors your finances in an auditable offline database."
                )}
              </p>
            </div>

            <div className="scroll-reveal rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {STORY_CONTRASTS.map((item) => (
                <div
                  key={item.problemTitle}
                  className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 sm:p-6 items-start"
                >
                  <div className="md:col-span-5 space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--negative)]">
                      {t("Common Friction")}
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {t(item.problemTitle)}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {t(item.problemCopy)}
                    </p>
                  </div>

                  <div
                    aria-hidden="true"
                    className="hidden md:flex md:col-span-1 justify-center pt-4 text-[var(--border-strong)] font-mono"
                  >
                    →
                  </div>

                  <div className="md:col-span-6 space-y-1 md:border-l md:border-[var(--border-subtle)] md:pl-6">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--positive)]">
                      {t("XakuFinance Approach")}
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {t(item.solutionTitle)}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {t(item.solutionCopy)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live Animated Analytics Showcase */}
        <section
          id="analytics"
          className="py-16 lg:py-20 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="scroll-reveal flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {t("Interactive Financial Visualization")}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  {t("Clarity built directly from double-entry journal postings")}
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  {t(
                    "Switch display currencies or cash-flow series below to inspect how XakuFinance visualizes balances, forecasts, and expense share without losing precision."
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--info-border)] bg-[var(--info-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--info)]">
                  {t("Sample demonstration data")}
                </span>
                <SegmentedControl
                  ariaLabel={t("Showcase currency display mode")}
                  options={localizedCurrencyOptions}
                  value={sampleCurrencyMode}
                  onChange={setSampleCurrencyMode}
                  size="xs"
                />
              </div>
            </div>

            <div className="scroll-reveal grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Primary Hero Area + Backdrop Bar Trend */}
              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {t("Net Worth History & Estimate")}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {t("Solid ledger snapshots over backdrop volume bars + dashed continuation")}
                    </p>
                  </div>
                  <TrendingUp className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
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
                  height={232}
                  ariaLabel={t("Sample net worth history and estimated continuation chart")}
                  formatLabel={(raw) => raw}
                />
              </div>

              {/* Interactive Cash Flow Forecast Columns (Ref 2 pattern) */}
              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    {t("Cash Flow Period Breakdown")}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t("Select Total income, Total expenses, or Net cash flow to re-animate columns")}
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
                  height={208}
                  ariaLabel={t("Sample interactive cash flow period chart")}
                />
              </div>

              {/* Expense Composition Donut + Safe-to-Spend Waterfall */}
              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    {t("Spending Breakdown Composition")}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t("Hover or focus any arc or category pill to isolate category spend")}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <FinancialDonutChart
                    items={localizedExpenseSlices}
                    centerTitle={t("Monthly Total")}
                    centerValue={formatChartValue(2340, "USD", sampleCurrencyMode, SAMPLE_FX_RATE)}
                    centerSubtext={t("4 categories")}
                    highlightedKey={highlightedCategory}
                    onHighlightKey={setHighlightedCategory}
                    size={172}
                    ariaLabel={t("Sample spending composition donut chart")}
                  />
                  <div className="grid grid-cols-1 gap-2 flex-1 w-full">
                    {localizedExpenseSlices.map((slice) => {
                      const active = highlightedCategory === slice.key;
                      return (
                        <button
                          key={slice.key}
                          type="button"
                          onMouseEnter={() => setHighlightedCategory(slice.key)}
                          onMouseLeave={() => setHighlightedCategory(null)}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2 text-xs transition-colors cursor-pointer text-left",
                            active
                              ? "border-[var(--accent-border)] bg-[var(--surface-raised)]"
                              : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--border)]"
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: slice.color }}
                            />
                            <span className="font-medium text-[var(--text)] truncate">
                              {slice.label}
                            </span>
                          </span>
                          <span className="font-tabular font-semibold text-[var(--text)] shrink-0">
                            {slice.displayValue}{" "}
                            <span className="text-[11px] font-normal text-[var(--text-muted)]">
                              ({slice.percentage.toFixed(0)}%)
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    {t("Safe-to-Spend Waterfall Bridge")}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t("Deducts fixed commitments & goal earmarks before computing daily headroom")}
                  </p>
                </div>
                <WaterfallChart
                  steps={localizedWaterfallSteps}
                  currency="USD"
                  currencyMode={sampleCurrencyMode}
                  usdToKhrRate={SAMPLE_FX_RATE}
                  height={210}
                  ariaLabel={t("Sample safe to spend waterfall calculation chart")}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Showcase */}
        <section id="capabilities" className="py-16 lg:py-20 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="scroll-reveal max-w-2xl space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                {t("Core Capabilities")}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                {t("Every workflow in one cohesive offline desk")}
              </h2>
            </div>

            <div
              role="tablist"
              aria-label={t("XakuFinance core capabilities")}
              className="scroll-reveal flex flex-wrap gap-2"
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
                      "rounded-[var(--radius-md)] border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                      selected
                        ? "border-[#F0B90B] bg-[#F0B90B] text-[#0B0E11]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    )}
                  >
                    {t(panel.label)}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              className="scroll-reveal grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                  <Sparkles className="w-3 h-3" />
                  {t(activePanel.shortTag)}
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text)]">
                  {t(activePanel.headline)}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {t(activePanel.summary)}
                </p>
                <ul className="space-y-2.5 pt-1">
                  {activePanel.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[var(--text-secondary)]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                      <span>{t(bullet)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-5 space-y-3">
                <div className="text-xs font-semibold text-[var(--text)] border-b border-[var(--border-subtle)] pb-2.5">
                  {t(activePanel.proofTitle)}
                </div>
                <div className="space-y-2.5">
                  {activePanel.proofRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-xs"
                    >
                      <span className="text-[var(--text-muted)]">{t(row.label)}</span>
                      <span
                        className={cn(
                          "font-mono font-semibold text-right",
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

        {/* Security & Data Protection */}
        <section
          id="security"
          aria-labelledby="security-heading"
          className="py-16 lg:py-20 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="scroll-reveal lg:col-span-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {t("Security & Local Custody")}
                </div>
                <h2
                  id="security-heading"
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]"
                >
                  {t("Defense-in-depth local privacy with strict storage boundaries")}
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  {t(
                    "Built on an encrypted SQLCipher local vault with native Windows key custody and no background web servers, cloud sync, or third-party bank scrapers."
                  )}
                </p>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                    <Lock className="w-4 h-4 text-[var(--positive)]" />
                    {t("Strict Content Security Policy")}
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    {t(
                      "Zero outbound telemetry, analytics beacons, or external asset CDNs. All fonts, icons, and ledger queries execute strictly offline on your workstation."
                    )}
                  </p>
                </div>
              </div>

              <div className="scroll-reveal lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {SECURITY_GUARANTEES.map((item) => (
                  <article
                    key={item.title}
                    className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)]">
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-mono font-semibold text-[var(--accent-text)]">
                          {t(item.badge)}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--text)]">{t(item.title)}</h3>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {t(item.detail)}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Download & Installer Verification */}
        <section id="download" className="py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="scroll-reveal grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {t("Open-Source Release · v1.0.0")}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  {t("Download XakuFinance for Windows")}
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  {t(
                    "Verify installer integrity locally via PowerShell before launching your encrypted vault. Source code and build manifests are open for inspection on GitHub."
                  )}
                </p>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    {t("PowerShell Checksum Verification")}
                  </div>
                  <pre className="overflow-x-auto rounded-[var(--radius-sm)] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    Get-FileHash .\{activeInstaller.filename} -Algorithm SHA256
                  </pre>
                </div>

                <div className="flex flex-wrap gap-3 text-xs">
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

              <div className="lg:col-span-7 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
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
                          "rounded-[var(--radius-lg)] border p-3.5 text-left transition-colors cursor-pointer",
                          active
                            ? "border-[#F0B90B] bg-[var(--accent-soft)]"
                            : "border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text)]">
                            {t(art.name)}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            {art.size}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          {t(art.subtitle)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--text)]">
                      {activeInstaller.filename}
                    </span>
                    <span className="text-[var(--text-muted)]">{t(activeInstaller.notes)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px]">
                    <span className="font-mono text-[var(--text-muted)] truncate">
                      SHA-256: {activeInstaller.sha256}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySha}
                      aria-label={t("Copy SHA-256 checksum")}
                      className="inline-flex items-center gap-1 shrink-0 text-[var(--accent-text)] hover:underline cursor-pointer"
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
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[#F0B90B] text-sm font-semibold text-[#0B0E11] hover:bg-[#F5C52B] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t("Download {filename}", { filename: activeInstaller.filename })}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface-sunken)] py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-[var(--text-muted)]">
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
            <a href="#architecture" className="hover:text-[var(--text)]">
              {t("Architecture")}
            </a>
            <a href="#analytics" className="hover:text-[var(--text)]">
              {t("Analytics")}
            </a>
            <a href="#capabilities" className="hover:text-[var(--text)]">
              {t("Capabilities")}
            </a>
            <a href="#download" className="hover:text-[var(--text)]">
              {t("Download")}
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text)] inline-flex items-center gap-1"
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
