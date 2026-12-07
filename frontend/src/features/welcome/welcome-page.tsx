import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArchiveRestore,
  Database,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { useWorkspace } from "@/lib/workspace-context";
import { LegacyMigrationDialog } from "@/features/migration/components/legacy-migration-dialog";

export const WelcomePage: React.FC = () => {
  const navigate = useNavigate();
  const { appInfo, workspace, initializeWorkspace } = useWorkspace();

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [displayName, setDisplayName] = useState(
    workspace?.display_name || "Personal Workspace"
  );
  const [reportingCurrency, setReportingCurrency] = useState(
    workspace?.reporting_currency || "USD"
  );
  const [timezone, setTimezone] = useState(workspace?.timezone || detectedTz);
  const [theme, setTheme] = useState<"dark" | "light" | "system">(
    workspace?.theme || "dark"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMigrationOpen, setIsMigrationOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingActionNotice, setPendingActionNotice] = useState<string | null>(null);

  const handleGetStarted = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPendingActionNotice(null);
    setIsSubmitting(true);
    try {
      await initializeWorkspace({
        display_name: displayName.trim() || "Personal Workspace",
        reporting_currency: reportingCurrency,
        locale: navigator.language || "en-US",
        timezone,
        theme,
        week_start: 1,
      });

      if (theme === "light") {
        document.documentElement.classList.remove("dark");
        document.documentElement.setAttribute("data-theme", "light");
        localStorage.setItem("theme", "light");
      } else {
        document.documentElement.classList.add("dark");
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("theme", "dark");
      }

      navigate("/app/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initialize local financial workspace."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between px-4 py-6 sm:px-8">
      {/* Top Bar */}
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <BrandLogo iconClassName="w-10 h-10" textClassName="text-lg" />
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
            <Lock className="w-3 h-3 text-[var(--accent-text)]" />
            <span>Local-First · Offline</span>
          </span>
          <AnimatedThemeToggler variant="circle" />
        </div>
      </header>

      {/* Main Card */}
      <main className="max-w-2xl w-full mx-auto my-8">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-xl space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent)]/12 border border-[var(--accent)]/30 text-[11px] font-semibold text-[var(--accent-text)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>XakuFinance {appInfo?.version ?? "1.0.0"}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
              Own your financial ledger.
            </h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Track your money, control your spending, and build your savings in an encrypted,
              local-first workspace stored directly on your computer — no cloud account or internet
              connection required.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[var(--negative-bg)] border border-[var(--negative-border)] text-xs text-[var(--negative)]">
              {error}
            </div>
          )}

          {pendingActionNotice && (
            <div className="p-3.5 rounded-xl bg-[var(--info-bg)] border border-[var(--info-border)] text-xs text-[var(--info)] leading-relaxed">
              {pendingActionNotice}
            </div>
          )}

          <form onSubmit={handleGetStarted} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="welcome-name"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Workspace / Display Name
                </label>
                <input
                  id="welcome-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Personal Workspace"
                  className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="welcome-currency"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Primary Reporting Currency
                </label>
                <select
                  id="welcome-currency"
                  value={reportingCurrency}
                  onChange={(e) => setReportingCurrency(e.target.value)}
                  className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="USD">USD ($) — US Dollar</option>
                  <option value="KHR">KHR (៛) — Cambodian Riel</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="welcome-timezone"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Timezone
                </label>
                <input
                  id="welcome-timezone"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="welcome-theme"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1"
                >
                  Appearance
                </label>
                <select
                  id="welcome-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as "dark" | "light" | "system")}
                  className="w-full rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="dark">Dark (Obsidian & Gold)</option>
                  <option value="light">Light (Alabaster & Brass)</option>
                  <option value="system">System Default</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gold text-sm font-semibold shadow-xs transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              <span>{isSubmitting ? "Creating Encrypted Workspace..." : "Get Started"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                setPendingActionNotice(
                  "Restore from Backup (.zip) becomes active once the portable encrypted backup & restore engine lands in Phase 6. Click Get Started to open your local workspace now."
                )
              }
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
            >
              <ArchiveRestore className="w-4 h-4 text-[var(--accent-text)]" />
              <span>Restore from Backup</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingActionNotice(null);
                setIsMigrationOpen(true);
              }}
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-xs font-medium text-[var(--text)] transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4 text-[var(--accent-text)]" />
              <span>Migrate Existing Data (0.1.0)</span>
            </button>
          </div>
        </div>
      </main>

      <LegacyMigrationDialog open={isMigrationOpen} onOpenChange={setIsMigrationOpen} />

      {/* Footer Security Info */}
      <footer className="max-w-4xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-faint)]">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)]" />
          <span>
            Encrypted at rest ({appInfo?.cipher_version || "SQLCipher"}) ·{" "}
            {appInfo?.data_dir || "%LOCALAPPDATA%/XakuFinance"}
          </span>
        </div>
        <span>Zero servers · Zero tracking · 100% yours</span>
      </footer>
    </div>
  );
};
