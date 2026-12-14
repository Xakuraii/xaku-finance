import React, { useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Globe,
  ShieldCheck,
  TrendingUp,
  Lock,
  Landmark,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { cn } from "@/lib/utils";

type PreviewTab = "flow" | "splits" | "fx" | "vault";
type PreviewCurrency = "USD" | "DUAL" | "KHR";

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string; Icon: React.ElementType }> = [
  { id: "flow", label: "Money Flow", Icon: LayoutDashboard },
  { id: "splits", label: "Ledger Splits", Icon: ArrowLeftRight },
  { id: "fx", label: "FX & Earmarks", Icon: Globe },
  { id: "vault", label: "Local Vault", Icon: ShieldCheck },
];

export const DesktopPreview: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PreviewTab>("flow");
  const [currencyMode, setCurrencyMode] = useState<PreviewCurrency>("USD");
  const [fxRate, setFxRate] = useState<4050 | 4100 | 4150>(4100);

  const dailyUsd = 28.4;
  const dailyKhr = Math.round(dailyUsd * fxRate).toLocaleString("en-US");
  const liquidUsd = 4280;
  const liquidKhr = Math.round(liquidUsd * fxRate).toLocaleString("en-US");
  const usdReserveInKhr = (500 * fxRate).toLocaleString("en-US");

  const dailyReadout =
    currencyMode === "KHR"
      ? `${dailyKhr} KHR / day`
      : currencyMode === "DUAL"
      ? `$${dailyUsd.toFixed(2)} · ${dailyKhr} KHR / day`
      : `$${dailyUsd.toFixed(2)} / day`;

  const liquidReadout =
    currencyMode === "KHR"
      ? `${liquidKhr} KHR`
      : currencyMode === "DUAL"
      ? `$4,280.00 · ${liquidKhr} KHR`
      : "$4,280.00";

  return (
    <div
      aria-label="Interactive XakuFinance desktop application preview"
      className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)] overflow-hidden"
    >
      {/* Window Title Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
          </div>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            XakuFinance Desktop — Command Center
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--info-border)] bg-[var(--info-bg)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--info)]">
            Sample data
          </span>
          <div
            role="group"
            aria-label="Preview display currency"
            className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-0.5"
          >
            {(["USD", "DUAL", "KHR"] as PreviewCurrency[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCurrencyMode(mode)}
                aria-pressed={currencyMode === mode}
                className={cn(
                  "px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[4px] transition-colors cursor-pointer",
                  currencyMode === mode
                    ? "bg-[#F0B90B] text-[#0B0E11]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* App Shell Body (Sidebar + Workspace) */}
      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[360px]">
        {/* Authentic Sidebar Preview */}
        <div className="md:col-span-3 border-b md:border-b-0 md:border-r border-[var(--border)] bg-[var(--surface-sunken)] p-3 flex md:flex-col justify-between gap-3">
          <div className="space-y-3 w-full">
            <div className="hidden md:flex items-center gap-2 px-2 py-1">
              <BrandLogo iconOnly iconClassName="w-5 h-5" />
              <span className="font-display text-xs font-bold text-[var(--text)]">
                Personal Vault
              </span>
            </div>

            <div className="flex md:flex-col gap-1 overflow-x-auto">
              {PREVIEW_TABS.map((tab) => {
                const Icon = tab.Icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-pressed={active}
                    className={cn(
                      "relative flex items-center gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap md:w-full text-left",
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--text)] font-semibold"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="hidden md:block absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#F0B90B]"
                      />
                    )}
                    <Icon
                      className={cn(
                        "w-3.5 h-3.5 shrink-0",
                        active ? "text-[var(--accent-text)]" : "text-[var(--text-faint)]"
                      )}
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden md:block rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 text-[11px] space-y-1">
            <div className="text-[var(--text-muted)] font-medium">Active FX Rate</div>
            <div className="font-mono font-semibold text-[var(--text)]">
              1 USD = {fxRate.toLocaleString("en-US")} KHR
            </div>
          </div>
        </div>

        {/* Main Workspace Panel */}
        <div className="md:col-span-9 p-4 sm:p-5 bg-[var(--bg)] space-y-4">
          {activeTab === "flow" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Liquid Cash Reserves
                  </div>
                  <div className="mt-1 text-lg font-bold font-tabular text-[var(--text)]">
                    {liquidReadout}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--positive)] font-tabular">
                    3 accounts reconciled
                  </div>
                </div>

                <div className="rounded-[var(--radius-lg)] border border-[var(--accent-border)] bg-[var(--surface)] p-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent-text)]">
                    Daily Safe-to-Spend
                  </div>
                  <div className="mt-1 text-lg font-bold font-tabular text-[var(--text)]">
                    {dailyReadout}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                    After bills &amp; savings earmarks
                  </div>
                </div>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Monthly Savings Rate
                  </div>
                  <div className="mt-1 text-lg font-bold font-tabular text-[var(--positive)]">
                    31.4%
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)] font-tabular">
                    +6.2% vs prior cycle
                  </div>
                </div>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    6-Month Cash Flow Velocity (Sample)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Income vs Expenses</span>
                </div>
                <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
                  {[
                    { m: "Jul", inc: 74, exp: 52 },
                    { m: "Aug", inc: 78, exp: 49 },
                    { m: "Sep", inc: 82, exp: 55 },
                    { m: "Oct", inc: 80, exp: 47 },
                    { m: "Nov", inc: 88, exp: 51 },
                    { m: "Dec", inc: 92, exp: 48 },
                  ].map((item) => (
                    <div key={item.m} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="w-full flex items-end justify-center gap-1 flex-1">
                        <div
                          className="w-2.5 sm:w-3 rounded-t-xs bg-[var(--chart-income)]"
                          style={{ height: `${item.inc}%` }}
                        />
                        <div
                          className="w-2.5 sm:w-3 rounded-t-xs bg-[var(--chart-expense)]"
                          style={{ height: `${item.exp}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {item.m}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "splits" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text)]">
                    Balanced multi-account posting
                  </h4>
                  <p className="text-xs text-[var(--text-muted)]">
                    Every split line posts to balanced double-entry journal rows verified in integer minor units.
                  </p>
                </div>
                <span className="rounded-[var(--radius-sm)] border border-[var(--positive-border)] bg-[var(--positive-bg)] px-2 py-0.5 text-[11px] font-mono font-semibold text-[var(--positive)]">
                  Drift: $0.00
                </span>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] text-xs">
                <div className="grid grid-cols-12 px-3.5 py-2 font-medium text-[var(--text-muted)] bg-[var(--surface-raised)]">
                  <span className="col-span-5">Posting Line</span>
                  <span className="col-span-4">Category</span>
                  <span className="col-span-3 text-right">Amount</span>
                </div>
                <div className="grid grid-cols-12 px-3.5 py-2.5 items-center">
                  <span className="col-span-5 font-medium text-[var(--text)]">
                    Makro Supermarket — Produce
                  </span>
                  <span className="col-span-4 text-[var(--text-secondary)]">Groceries</span>
                  <span className="col-span-3 text-right font-tabular text-[var(--negative)]">
                    -$64.50
                  </span>
                </div>
                <div className="grid grid-cols-12 px-3.5 py-2.5 items-center">
                  <span className="col-span-5 font-medium text-[var(--text)]">
                    Makro Supermarket — Household
                  </span>
                  <span className="col-span-4 text-[var(--text-secondary)]">Home Supplies</span>
                  <span className="col-span-3 text-right font-tabular text-[var(--negative)]">
                    -$21.50
                  </span>
                </div>
                <div className="grid grid-cols-12 px-3.5 py-2.5 items-center bg-[var(--surface-raised)]/50">
                  <span className="col-span-5 font-medium text-[var(--text)]">
                    ABA Checking Credit
                  </span>
                  <span className="col-span-4 text-[var(--text-muted)]">Settlement Account</span>
                  <span className="col-span-3 text-right font-tabular font-semibold text-[var(--text)]">
                    $86.00
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === "fx" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text)]">
                    Multi-Currency USD &amp; KHR Precision
                  </h4>
                  <p className="text-xs text-[var(--text-muted)]">
                    Switch reference FX spread live without mutating underlying native balances.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {([4050, 4100, 4150] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setFxRate(rate)}
                      aria-pressed={fxRate === rate}
                      className={cn(
                        "rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] font-mono font-medium cursor-pointer transition-colors",
                        fxRate === rate
                          ? "border-[#F0B90B] bg-[#F0B90B] text-[#0B0E11] font-semibold"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                      )}
                    >
                      {rate.toLocaleString("en-US")} KHR
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      KHR Cash &amp; QR Wallet
                    </span>
                    <span className="font-mono">KHR</span>
                  </div>
                  <div className="text-lg font-bold font-tabular text-[var(--text)]">
                    1,640,000 KHR
                  </div>
                  <div className="text-xs font-mono text-[var(--text-muted)]">
                    ≈ ${(1640000 / fxRate).toFixed(2)} USD at {fxRate.toLocaleString("en-US")}
                  </div>
                </div>

                <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
                  <div className="text-sm font-semibold text-[var(--text)]">
                    Travel Reserve (Earmark)
                  </div>
                  <div className="text-lg font-bold font-tabular text-[var(--text)]">
                    $500.00 USD
                  </div>
                  <div className="text-xs font-mono text-[var(--text-muted)]">
                    ≈ {usdReserveInKhr} KHR · Virtual reserve inside checking
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "vault" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[var(--positive)]" />
                  Zero-Network Encrypted Storage Posture
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { label: "Database Engine", value: "SQLCipher 4 (AES-256)" },
                  { label: "Key Custody", value: "Windows Credential Manager" },
                  { label: "Portable Backups", value: "Argon2id + SHA-256 Manifest" },
                  { label: "Outbound Requests", value: "0 external endpoints" },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3"
                  >
                    <div className="text-[11px] text-[var(--text-muted)]">{row.label}</div>
                    <div className="mt-1 font-mono font-semibold text-[var(--text)]">
                      {row.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
