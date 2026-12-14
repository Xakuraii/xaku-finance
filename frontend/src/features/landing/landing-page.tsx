import React, { useState } from "react";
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
} from "lucide-react";
import {
  BENCHMARK_HIGHLIGHTS,
  CAPABILITY_PANELS,
  GITHUB_RELEASE_TAG_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  STORY_CONTRASTS,
  WINDOWS_INSTALLERS,
} from "./landing-data";
import { LandingHeader } from "./components/landing-header";
import { DesktopPreview } from "./components/desktop-preview";
import { BrandLogo } from "@/components/brand-logo";
import { FinancialLineAreaChart, WaterfallChart } from "@/components/charts";
import { cn } from "@/lib/utils";

const SAMPLE_NET_WORTH_LABELS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan (Est)"];
const SAMPLE_ACTUAL_NET_WORTH = [9400, 10150, 10890, 11420, 12180, 12850, null];
const SAMPLE_PROJECTED_NET_WORTH = [null, null, null, null, null, 12850, 13620];

const SAMPLE_WATERFALL_STEPS = [
  { key: "liquid", label: "Liquid Cash", value: 4280, kind: "start" as const, color: "var(--chart-1)" },
  { key: "bills", label: "Fixed Bills", value: -1620, kind: "delta" as const, color: "var(--chart-expense)" },
  { key: "earmarks", label: "Goal Earmarks", value: -1808, kind: "delta" as const, color: "var(--chart-4)" },
  { key: "safe", label: "Safe-to-Spend", value: 852, kind: "total" as const, color: "var(--chart-income)" },
];

export const LandingPage: React.FC = () => {
  const [selectedCapability, setSelectedCapability] =
    useState<(typeof CAPABILITY_PANELS)[number]["id"]>("ledger");
  const [selectedInstallerId, setSelectedInstallerId] = useState<"nsis" | "msi">("nsis");
  const [copiedSha, setCopiedSha] = useState(false);

  const activePanel =
    CAPABILITY_PANELS.find((p) => p.id === selectedCapability) ?? CAPABILITY_PANELS[0];
  const activeInstaller =
    WINDOWS_INSTALLERS.find((i) => i.id === selectedInstallerId) ?? WINDOWS_INSTALLERS[0];

  const handleCopySha = () => {
    void navigator.clipboard?.writeText(activeInstaller.sha256);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  return (
    <div className="landing-page min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
      <LandingHeader />

      <main>
        {/* Hero Section */}
        <section className="border-b border-[var(--border-subtle)] pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-8 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-text)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Local-First Double-Entry Accounting · Windows Desktop</span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[var(--text)] leading-[1.08]">
                  Master your money. Own your financial future.
                </h1>

                <p className="max-w-2xl text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                  A self-contained personal finance desktop vault powered by Rust and SQLCipher.
                  Track multi-currency USD &amp; KHR accounts in exact integer minor units, plan
                  budgets with Safe-to-Spend pacing, and keep 100% of your financial ledger on your
                  own hardware.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={activeInstaller.downloadUrl}
                    className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[#F0B90B] px-5 text-sm font-semibold text-[#0B0E11] hover:bg-[#F5C52B] transition-colors shadow-xs"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download for Windows (v1.0.0)</span>
                  </a>

                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors"
                  >
                    <Github className="w-4 h-4 shrink-0" />
                    <span>Explore Source</span>
                  </a>

                  <a
                    href="#analytics"
                    className="inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
                  >
                    <span>See Analytics Showcase</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Architecture at a Glance
                </div>
                <ul className="space-y-2.5 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>Integer minor-unit Rust ledger — zero floating-point drift</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>SQLCipher encrypted local storage + OS credential custody</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                    <span>Native USD &amp; KHR workspaces with explicit FX rates</span>
                  </li>
                </ul>
              </div>
            </div>

            <DesktopPreview />
          </div>
        </section>

        {/* Architecture & Editorial Story Contrast */}
        <section id="architecture" className="py-16 lg:py-20 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                Why Local-First Double-Entry
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                Engineered to eliminate subscription clutter and spreadsheet drift
              </h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Instead of sync brittle bank scrapers or fragile spreadsheets, XakuFinance anchors
                your finances in an auditable offline database.
              </p>
            </div>

            <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {STORY_CONTRASTS.map((item) => (
                <div
                  key={item.problemTitle}
                  className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 sm:p-6 items-start"
                >
                  <div className="md:col-span-5 space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--negative)]">
                      Common Friction
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {item.problemTitle}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {item.problemCopy}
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
                      XakuFinance Approach
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {item.solutionTitle}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {item.solutionCopy}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Analytics Showcase */}
        <section
          id="analytics"
          className="py-16 lg:py-20 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  Financial Visualization
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  Clarity built directly from double-entry journal postings
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Historical figures plot as solid lines with exact point geometry; forward projections
                  use dashed segments so estimates are never confused with posted facts.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--info-border)] bg-[var(--info-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--info)]">
                Sample demonstration data
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      Net Worth History &amp; Estimate
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Actual end-of-month balances vs dashed projected trajectory
                    </p>
                  </div>
                </div>
                <FinancialLineAreaChart
                  labels={SAMPLE_NET_WORTH_LABELS}
                  series={[
                    {
                      key: "actual",
                      label: "Actual Net Worth",
                      color: "var(--chart-1)",
                      areaFill: true,
                      values: SAMPLE_ACTUAL_NET_WORTH,
                    },
                    {
                      key: "projected",
                      label: "Estimated Continuation",
                      color: "var(--chart-income)",
                      dashed: true,
                      values: SAMPLE_PROJECTED_NET_WORTH,
                    },
                  ]}
                  currency="USD"
                  currencyMode="USD"
                  usdToKhrRate={4100}
                  height={224}
                  ariaLabel="Sample net worth history and estimated continuation chart"
                  formatLabel={(raw) => raw}
                />
              </div>

              <div className="lg:col-span-5 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Safe-to-Spend Waterfall Bridge
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Deducts fixed commitments &amp; goal earmarks before computing daily headroom
                  </p>
                </div>
                <WaterfallChart
                  steps={SAMPLE_WATERFALL_STEPS}
                  currency="USD"
                  currencyMode="USD"
                  usdToKhrRate={4100}
                  height={224}
                  ariaLabel="Sample safe to spend waterfall calculation chart"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Showcase */}
        <section id="capabilities" className="py-16 lg:py-20 border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                Core Capabilities
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                Every workflow in one cohesive offline desk
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="XakuFinance core capabilities"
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
                      "rounded-[var(--radius-md)] border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                      selected
                        ? "border-[#F0B90B] bg-[#F0B90B] text-[#0B0E11]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    )}
                  >
                    {panel.label}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                  <Sparkles className="w-3 h-3" />
                  {activePanel.shortTag}
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text)]">
                  {activePanel.headline}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {activePanel.summary}
                </p>
                <ul className="space-y-2.5 pt-1">
                  {activePanel.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[var(--text-secondary)]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-5 space-y-3">
                <div className="text-xs font-semibold text-[var(--text)] border-b border-[var(--border-subtle)] pb-2.5">
                  {activePanel.proofTitle}
                </div>
                <div className="space-y-2.5">
                  {activePanel.proofRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-xs"
                    >
                      <span className="text-[var(--text-muted)]">{row.label}</span>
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
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Engineering Benchmarks */}
        <section
          id="security"
          className="py-16 lg:py-20 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  Security &amp; Footprint
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  Native Rust efficiency with transparent storage boundaries
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Measured directly on the native Tauri 2 + SQLCipher release architecture compared
                  to the superseded local web stack. No background servers or browser extensions.
                </p>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                    <Lock className="w-4 h-4 text-[var(--positive)]" />
                    Strict Content Security Policy
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Zero outbound telemetry, analytics beacons, or external asset CDNs. All fonts,
                    icons, and database queries stay offline.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3">
                {BENCHMARK_HIGHLIGHTS.map((b) => (
                  <div
                    key={b.metric}
                    className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text)]">{b.metric}</span>
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-[var(--text-muted)] line-through">{b.before}</span>
                        <span className="font-bold text-[var(--positive)]">{b.after}</span>
                        <span className="rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                          {b.gain}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{b.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Download & Installer Verification */}
        <section id="download" className="py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  Open-Source Release · v1.0.0
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
                  Download XakuFinance for Windows
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Verify installer integrity locally via PowerShell before launching your encrypted
                  vault. Source code and build manifests are open for inspection on GitHub.
                </p>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    PowerShell Checksum Verification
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
                    <span>Release Notes v1.0.0</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:underline"
                  >
                    <span>All GitHub Releases</span>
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
                            {art.name}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            {art.size}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">{art.subtitle}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--text)]">
                      {activeInstaller.filename}
                    </span>
                    <span className="text-[var(--text-muted)]">{activeInstaller.notes}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px]">
                    <span className="font-mono text-[var(--text-muted)] truncate">
                      SHA-256: {activeInstaller.sha256}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySha}
                      aria-label="Copy SHA-256 checksum"
                      className="inline-flex items-center gap-1 shrink-0 text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      {copiedSha ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <a
                    href={activeInstaller.downloadUrl}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[#F0B90B] text-sm font-semibold text-[#0B0E11] hover:bg-[#F5C52B] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {activeInstaller.filename}</span>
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
              <div>Local-first encrypted personal finance for Windows.</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#architecture" className="hover:text-[var(--text)]">
              Architecture
            </a>
            <a href="#analytics" className="hover:text-[var(--text)]">
              Analytics
            </a>
            <a href="#capabilities" className="hover:text-[var(--text)]">
              Capabilities
            </a>
            <a href="#download" className="hover:text-[var(--text)]">
              Download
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
