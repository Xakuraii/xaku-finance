import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Lock,
  Monitor,
  Scale,
  ShieldCheck,
  Terminal,
  Wallet,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import {
  BENCHMARK_HIGHLIGHTS,
  CAPABILITY_PANELS,
  CapabilityPanel,
  GITHUB_RELEASE_TAG_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  STORY_CONTRASTS,
  WINDOWS_INSTALLERS,
} from "./landing-data";

type PreviewTab = "flow" | "ledger" | "fx" | "vault";
type PreviewCurrencyMode = "USD" | "DUAL" | "KHR";

const PREVIEW_CATEGORIES = [
  { name: "Rent & Utilities", spentUsd: 420, budgetUsd: 450, tag: "essential" },
  { name: "Food & Groceries", spentUsd: 265, budgetUsd: 350, tag: "essential" },
  { name: "Transport & Fuel", spentUsd: 78, budgetUsd: 120, tag: "important" },
  { name: "Dining & Impulse", spentUsd: 92, budgetUsd: 100, tag: "lifestyle" },
];

export const LandingPage: React.FC = () => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>("flow");
  const [currencyMode, setCurrencyMode] = useState<PreviewCurrencyMode>("DUAL");
  const [fxRate, setFxRate] = useState<4050 | 4100 | 4150>(4100);
  const [activeCapabilityId, setActiveCapabilityId] =
    useState<CapabilityPanel["id"]>("ledger");
  const [selectedInstallerId, setSelectedInstallerId] = useState<"nsis" | "msi">("nsis");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedCapability =
    CAPABILITY_PANELS.find((item) => item.id === activeCapabilityId) ?? CAPABILITY_PANELS[0];
  const selectedInstaller =
    WINDOWS_INSTALLERS.find((item) => item.id === selectedInstallerId) ?? WINDOWS_INSTALLERS[0];

  const checkingUsd = 1480.5;
  const emergencyEarmarkUsd = 900.0;
  const khrWallet = 1640000;
  const consolidatedUsd = checkingUsd + khrWallet / fxRate;
  const consolidatedKhr = Math.round(checkingUsd * fxRate + khrWallet);
  const safeDailyUsd = 28.4;

  const formatPreviewMoney = (usdAmount: number): string => {
    const khrValue = Math.round(usdAmount * fxRate);
    if (currencyMode === "KHR") {
      return `${khrValue.toLocaleString("en-US")} KHR`;
    }
    const usdStr = `$${usdAmount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    if (currencyMode === "DUAL") {
      return `${usdStr} (${khrValue.toLocaleString("en-US")} KHR)`;
    }
    return usdStr;
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts; ignore silently.
    }
  };

  return (
    <div id="top" className="landing-page min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
      {/* Top navigation */}
      <header className="landing-header sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="focus-visible:outline-none">
            <BrandLogo iconClassName="w-9 h-9" />
          </a>

          <nav
            aria-label="Primary"
            className="landing-nav hidden lg:flex items-center gap-1 text-sm text-[var(--text-muted)]"
          >
            <a href="#story" className="hover:text-[var(--text)] transition-colors">
              Why XakuFinance
            </a>
            <a href="#capabilities" className="hover:text-[var(--text)] transition-colors">
              Capabilities
            </a>
            <a href="#security" className="hover:text-[var(--text)] transition-colors">
              Speed &amp; Security
            </a>
            <a href="#download" className="hover:text-[var(--text)] transition-colors">
              Download
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[var(--text)] transition-colors"
            >
              <span>GitHub</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <AnimatedThemeToggler variant="circle" />
            <a
              href="#download"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download v1.0.0</span>
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* Asymmetric Split Hero + Interactive Desktop Workspace Preview */}
        <section className="landing-hero relative overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-muted)]">
                  <span className="w-2 h-2 rounded-full bg-[var(--positive)]" />
                  <span>Release v1.0.0 for Windows x64 — MIT open source</span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl xl:text-6xl font-bold tracking-[-0.045em] leading-[1.06] text-[var(--text)] max-w-xl">
                  Take full control of your monthly money flow.
                </h1>

                <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed max-w-xl">
                  Built so your money stops slipping away unnoticed before month-end. XakuFinance
                  pairs strict double-entry accounting, category spending pacing, and dual USD/KHR
                  multi-currency balances inside a fast, AES-256 encrypted desktop app—with zero
                  servers, zero logins, and zero subscription fees.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={selectedInstaller.downloadUrl}
                    className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-sm shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download for Windows ({selectedInstaller.size})</span>
                  </a>

                  <a
                    href="#download"
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-sm font-medium text-[var(--text)] transition-colors"
                  >
                    <span>Verify SHA-256 &amp; installers</span>
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
                  </a>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[var(--positive)]" />
                    SQLCipher 4 encryption
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-[var(--accent-text)]" />
                    Double-entry zero-sum ledger
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-[var(--text-muted)]" />
                    Opens straight to dashboard
                  </span>
                </div>
              </div>

              {/* Interactive XakuFinance Desktop Showcase */}
              <div className="lg:col-span-6 relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-3xl bg-[radial-gradient(circle_at_top_right,rgba(240,185,11,0.14),transparent_62%)]"
                />

                <div className="landing-preview relative rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xl">
                  {/* Window Top Bar */}
                  <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-raised)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src="/XakuFinance.svg"
                        alt=""
                        className="w-5 h-5 object-contain shrink-0"
                      />
                      <span className="text-xs font-semibold text-[var(--text)] truncate">
                        XakuFinance 1.0.0 — Personal Workspace
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        role="group"
                        aria-label="Preview currency display mode"
                        className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-mono"
                      >
                        {(["USD", "DUAL", "KHR"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setCurrencyMode(m)}
                            className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                              currencyMode === m
                                ? "bg-[var(--accent)] text-[var(--on-accent)] font-semibold"
                                : "text-[var(--text-muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--positive-bg)] text-[var(--positive)] border border-[var(--positive-border)]">
                        0 drift
                      </span>
                    </div>
                  </div>

                  {/* Interactive View Tabs */}
                  <div className="px-4 pt-2 border-b border-[var(--border)] flex items-center gap-1 overflow-x-auto">
                    {(
                      [
                        { id: "flow", label: "Money Flow" },
                        { id: "ledger", label: "Ledger Splits" },
                        { id: "fx", label: "FX & Earmarks" },
                        { id: "vault", label: "Local Vault" },
                      ] as const
                    ).map((tab) => {
                      const active = previewTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPreviewTab(tab.id)}
                          className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? "border-[var(--accent)] text-[var(--text)]"
                              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Preview Canvas */}
                  <div className="p-5 min-h-[340px] flex flex-col justify-between gap-4">
                    {previewTab === "flow" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
                            <div className="text-[11px] text-[var(--text-muted)]">
                              Consolidated Net Worth
                            </div>
                            <div className="font-mono font-bold text-base sm:text-lg text-[var(--text)] mt-1 tabular-nums">
                              {formatPreviewMoney(consolidatedUsd)}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
                            <div className="text-[11px] text-[var(--text-muted)]">
                              Safe-to-Spend Daily Limit
                            </div>
                            <div className="font-mono font-bold text-base sm:text-lg text-[var(--positive)] mt-1 tabular-nums">
                              {formatPreviewMoney(safeDailyUsd)} / day
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--text)]">
                              Monthly Budget Utilization
                            </span>
                            <span className="font-mono text-[var(--text-muted)]">
                              1 USD = {fxRate.toLocaleString("en-US")} KHR
                            </span>
                          </div>
                          <div className="space-y-2">
                            {PREVIEW_CATEGORIES.map((cat) => {
                              const pct = Math.min(
                                100,
                                Math.round((cat.spentUsd / cat.budgetUsd) * 100)
                              );
                              const nearCap = pct >= 90;
                              return (
                                <div key={cat.name} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-[var(--text)] flex items-center gap-2">
                                      <span>{cat.name}</span>
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
                                        {cat.tag}
                                      </span>
                                    </span>
                                    <span className="font-mono text-[var(--text-muted)] tabular-nums">
                                      ${cat.spentUsd} / ${cat.budgetUsd}
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-raised)] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        nearCap ? "bg-[var(--warning)]" : "bg-[var(--accent)]"
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {previewTab === "ledger" && (
                      <div className="space-y-4">
                        <div className="flex items-baseline justify-between">
                          <div>
                            <div className="text-xs text-[var(--text-muted)]">
                              Sample journal entry: Grocery Split
                            </div>
                            <div className="text-base font-semibold text-[var(--text)] mt-0.5">
                              Balanced multi-account posting
                            </div>
                          </div>
                          <span className="font-mono text-xs text-[var(--positive)] font-semibold">
                            SUM = 0
                          </span>
                        </div>

                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] divide-y divide-[var(--border)] text-xs font-mono">
                          <div className="flex items-center justify-between px-3.5 py-2.5">
                            <span className="text-[var(--text)] font-sans">
                              ABA Checking (Asset)
                            </span>
                            <span className="text-[var(--negative)]">-42.50 USD</span>
                          </div>
                          <div className="flex items-center justify-between px-3.5 py-2.5">
                            <span className="text-[var(--text)] font-sans">
                              Groceries (essential)
                            </span>
                            <span className="text-[var(--positive)]">+34.00 USD</span>
                          </div>
                          <div className="flex items-center justify-between px-3.5 py-2.5">
                            <span className="text-[var(--text)] font-sans">
                              Household Supplies (important)
                            </span>
                            <span className="text-[var(--positive)]">+8.50 USD</span>
                          </div>
                          <div className="flex items-center justify-between px-3.5 py-2.5">
                            <span className="text-[var(--text)] font-sans">
                              Cash Wallet → Coffee (lifestyle)
                            </span>
                            <span className="text-[var(--text-muted)]">-18,000 / +18,000 KHR</span>
                          </div>
                        </div>

                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          Stored as integer minor units (<code className="font-mono">-4250</code>,{" "}
                          <code className="font-mono">+3400</code>,{" "}
                          <code className="font-mono">+850</code>). SQLite triggers reject any
                          transaction whose postings fail to balance to zero.
                        </p>
                      </div>
                    )}

                    {previewTab === "fx" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs text-[var(--text-muted)]">
                              USD Checking + KHR Cash (Earmark Protected)
                            </div>
                            <div className="text-xl font-bold font-mono text-[var(--text)] mt-0.5 tabular-nums">
                              ${consolidatedUsd.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </div>
                            <div className="text-xs font-mono text-[var(--text-muted)]">
                              ≈ {consolidatedKhr.toLocaleString("en-US")} KHR
                            </div>
                          </div>
                          <span className="text-xs px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface-raised)] font-mono text-[var(--accent-text)]">
                            1 USD = {fxRate.toLocaleString("en-US")} KHR
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-xs text-[var(--text-muted)]">
                            Simulate workspace FX rate:
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {([4050, 4100, 4150] as const).map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => setFxRate(rate)}
                                className={`py-2 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                                  fxRate === rate
                                    ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)] font-semibold"
                                    : "bg-[var(--surface-raised)] text-[var(--text)] border-[var(--border)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                {rate.toLocaleString("en-US")} KHR
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="p-3 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                            <div className="text-[var(--text-muted)]">Spendable Checking</div>
                            <div className="font-mono font-semibold text-[var(--text)] mt-1">
                              ${(checkingUsd - emergencyEarmarkUsd).toFixed(2)} free
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                              $900.00 earmarked
                            </div>
                          </div>
                          <div className="p-3 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                            <div className="text-[var(--text-muted)]">KHR Wallet (0 dp)</div>
                            <div className="font-mono font-semibold text-[var(--text)] mt-1">
                              1,640,000 KHR
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                              Exact integer Riel
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {previewTab === "vault" && (
                      <div className="space-y-4">
                        <div>
                          <div className="text-xs text-[var(--text-muted)]">
                            Local Storage &amp; Recovery Guarantees
                          </div>
                          <div className="text-base font-semibold text-[var(--text)] mt-0.5">
                            Encrypted single-file database
                          </div>
                        </div>

                        <div className="space-y-2.5 text-xs">
                          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                            <span className="text-[var(--text-muted)]">Database cipher</span>
                            <span className="font-mono font-medium text-[var(--text)]">
                              SQLCipher 4 (AES-256)
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                            <span className="text-[var(--text-muted)]">Key custody</span>
                            <span className="font-mono font-medium text-[var(--text)]">
                              Windows Credential Manager
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
                            <span className="text-[var(--text-muted)]">Portable backup</span>
                            <span className="font-mono font-medium text-[var(--text)]">
                              Argon2id + SHA-256 .zip
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                        <span>Runs locally offline — zero external API calls</span>
                      </span>
                      <span className="font-mono text-[var(--text)]">$0 / forever</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Why XakuFinance Exists — Problem to Solution Contrast */}
        <section
          id="story"
          className="border-t border-[var(--border)] bg-[var(--surface)]/55 py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                Why XakuFinance was built
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Every month, small untracked spending and scattered transfers make money disappear
                without realizing where it went. XakuFinance turns guesswork into deliberate daily
                discipline without forcing cloud accounts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {STORY_CONTRASTS.map((item) => (
                <div
                  key={item.problemTitle}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[var(--negative)]">The problem</div>
                    <h3 className="font-semibold text-base text-[var(--text)]">
                      {item.problemTitle}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {item.problemCopy}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[var(--border)] space-y-1.5">
                    <div className="text-xs font-medium text-[var(--positive)]">
                      How XakuFinance solves it
                    </div>
                    <div className="font-semibold text-sm text-[var(--text)]">
                      {item.solutionTitle}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {item.solutionCopy}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Capabilities Workbench */}
        <section id="capabilities" className="border-t border-[var(--border)] py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                A complete financial workbench, not just an expense log
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Select a core area below to inspect the accounting rules, currency math, pacing
                formulas, and encryption behind XakuFinance 1.0.0.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div
                role="tablist"
                aria-label="XakuFinance capabilities"
                className="lg:col-span-4 flex flex-col gap-2"
              >
                {CAPABILITY_PANELS.map((panel) => {
                  const active = panel.id === activeCapabilityId;
                  return (
                    <button
                      key={panel.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCapabilityId(panel.id)}
                      className={`text-left px-4 py-3.5 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--surface-raised)] border-[var(--accent)] text-[var(--text)]"
                          : "bg-transparent border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]"
                      }`}
                    >
                      <div className="text-[11px] text-[var(--accent-text)] font-medium">
                        {panel.shortTag}
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{panel.label}</div>
                    </button>
                  );
                })}
              </div>

              <div
                role="tabpanel"
                className="lg:col-span-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6"
              >
                <div className="space-y-2">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text)]">
                    {selectedCapability.headline}
                  </h3>
                  <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed max-w-2xl">
                    {selectedCapability.summary}
                  </p>
                </div>

                <ul className="space-y-2.5 pt-3 border-t border-[var(--border)]">
                  {selectedCapability.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-3 text-sm text-[var(--text)]">
                      <Check className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text)]">
                    {selectedCapability.proofTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {selectedCapability.proofRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
                      >
                        <span className="text-[var(--text-muted)]">{row.label}</span>
                        <span
                          className={`font-mono font-semibold ${
                            row.tone === "positive"
                              ? "text-[var(--positive)]"
                              : row.tone === "accent"
                              ? "text-[var(--accent-text)]"
                              : "text-[var(--text)]"
                          }`}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architecture & Measured Performance */}
        <section
          id="security"
          className="border-t border-[var(--border)] bg-[var(--surface)]/55 py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-7 space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  Re-engineered from Python and PostgreSQL to Rust and SQLCipher
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed max-w-2xl">
                  Version 1.0.0 removes hosted servers, Python runtimes, and external PostgreSQL
                  daemons completely. Every command runs natively inside the desktop binary against
                  a single encrypted SQLite file.
                </p>
              </div>
              <div className="lg:col-span-5 lg:text-right text-xs text-[var(--text-muted)]">
                Measured in release benchmarks at 10,000 encrypted transactions (see{" "}
                <span className="font-mono text-[var(--text)]">docs/PERFORMANCE.md</span>).
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BENCHMARK_HIGHLIGHTS.map((row) => (
                <div
                  key={row.metric}
                  className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[var(--text)]">{row.metric}</span>
                    <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-[var(--positive-bg)] text-[var(--positive)] border border-[var(--positive-border)]">
                      {row.gain}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono text-lg font-bold text-[var(--accent-text)]">
                      {row.after}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">prev: {row.before}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-raised)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--positive)]"
                      style={{ width: `${row.reductionPercent}%` }}
                    />
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{row.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Download & Quick Start */}
        <section id="download" className="border-t border-[var(--border)] py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                Download XakuFinance 1.0.0
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Install locally on Windows 10 or Windows 11 (x64) with zero runtime dependencies.
                Existing 0.1.0 users can import PostgreSQL JSON exports directly from Settings →
                Backup &amp; Restore.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Installer picker & download action */}
              <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Monitor className="w-5 h-5 text-[var(--accent-text)]" />
                    <span className="font-semibold text-base text-[var(--text)]">
                      Windows (64-bit x64)
                    </span>
                  </div>
                  <span className="text-xs font-mono text-[var(--text-muted)]">v1.0.0</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {WINDOWS_INSTALLERS.map((installer) => {
                    const active = installer.id === selectedInstaller.id;
                    return (
                      <button
                        key={installer.id}
                        type="button"
                        onClick={() => setSelectedInstallerId(installer.id)}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                          active
                            ? "border-[var(--accent)] bg-[var(--surface-raised)]"
                            : "border-[var(--border)] bg-transparent hover:bg-[var(--surface-raised)]/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text)]">
                            {installer.name}
                          </span>
                          {installer.recommended && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--on-accent)]">
                              Recommended
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">{installer.subtitle}</div>
                        <div className="text-xs font-mono text-[var(--text)] pt-1">
                          {installer.filename} ({installer.size})
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {selectedInstaller.notes}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={selectedInstaller.downloadUrl}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {selectedInstaller.filename}</span>
                  </a>
                  <a
                    href={GITHUB_RELEASE_TAG_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors"
                  >
                    <span>All GitHub Release assets</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* SHA-256 verification box */}
                <div className="pt-4 border-t border-[var(--border)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text)]">
                      Verify SHA-256 checksum ({selectedInstaller.filename})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy("sha", selectedInstaller.sha256)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      {copiedKey === "sha" ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy hash</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] font-mono text-[11px] text-[var(--text-muted)] break-all">
                    {selectedInstaller.sha256}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Unsigned open-source release: if Windows SmartScreen prompts, choose{" "}
                    <strong className="text-[var(--text)]">More info → Run anyway</strong> and
                    confirm <span className="font-mono text-[var(--text)]">Get-FileHash</span>{" "}
                    against <span className="font-mono text-[var(--text)]">SHA256SUMS.txt</span> on
                    GitHub Releases.
                  </p>
                </div>
              </div>

              {/* Quick start + Build from source + platform availability */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
                  <div className="text-sm font-semibold text-[var(--text)]">
                    First-launch workflow
                  </div>
                  <ol className="space-y-2 text-xs text-[var(--text-muted)]">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[var(--accent-text)] font-semibold">1.</span>
                      <span>
                        Run the Windows installer—no database servers or dev tools required.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[var(--accent-text)] font-semibold">2.</span>
                      <span>
                        Opens straight into your personal dashboard with an encrypted local vault.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[var(--accent-text)] font-semibold">3.</span>
                      <span>
                        Add cash/bank accounts, set monthly budgets, and export Argon2id backups
                        anytime.
                      </span>
                    </li>
                  </ol>
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <Terminal className="w-4 h-4 text-[var(--accent-text)]" />
                    <span>Build from source</span>
                  </div>
                  <div className="relative rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] p-3.5 font-mono text-xs text-[var(--text)] space-y-1">
                    <div>git clone {GITHUB_REPO_URL}.git</div>
                    <div>cd xaku-finance</div>
                    <div>.\scripts\run.ps1 build</div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          "cmd",
                          `git clone ${GITHUB_REPO_URL}.git; cd xaku-finance; .\\scripts\\run.ps1 build`
                        )
                      }
                      aria-label="Copy build commands"
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      {copiedKey === "cmd" ? (
                        <Check className="w-3.5 h-3.5 text-[var(--positive)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <HardDrive className="w-4 h-4 text-[var(--accent-text)]" />
                    <span>Platform availability</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1.5 border-b border-[var(--border)]">
                      <span className="text-[var(--text)]">Windows 10 / 11 (x64)</span>
                      <span className="text-[var(--positive)] font-medium">Available (v1.0.0)</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-[var(--border)]">
                      <span className="text-[var(--text)]">macOS (Apple Silicon &amp; Intel)</span>
                      <span className="text-[var(--text-muted)]">Planned</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-[var(--text)]">Linux (AppImage / .deb)</span>
                      <span className="text-[var(--text-muted)]">Planned</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <BrandLogo iconClassName="w-7 h-7" textClassName="text-sm" />
            <span>Open source under the MIT License · Copyright © 2026 Xakuraii.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#story" className="hover:text-[var(--text)] transition-colors">
              Why XakuFinance
            </a>
            <a href="#capabilities" className="hover:text-[var(--text)] transition-colors">
              Capabilities
            </a>
            <a href="#security" className="hover:text-[var(--text)] transition-colors">
              Architecture
            </a>
            <a href="#download" className="hover:text-[var(--text)] transition-colors">
              Download
            </a>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--text)] transition-colors"
            >
              Releases
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
