import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SpendingByTagCard } from "../components/spending-by-tag-card";
import { NetWorthCard } from "../components/net-worth-card";
import { NetWorthChart } from "../components/net-worth-chart";
import { SafeToSpendCard } from "../components/safe-to-spend-card";
import { DailyAllowanceCard } from "../components/daily-allowance-card";
import { ReportsView } from "../components/reports-view";
import { RecurringObligationsPanel } from "../components/recurring-obligations-panel";
import { SmartInsightsPanel } from "../components/smart-insights-panel";
import { PeriodComparePanel } from "../components/period-compare-panel";
import { useWorkspace } from "@/lib/workspace-context";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";
import { PageHeader, SegmentedControl } from "@/components/ui";
import {
  ArrowLeftRight,
  BarChart3,
  Landmark,
  PieChart,
  Sparkles,
  FileSpreadsheet,
  Lightbulb,
} from "lucide-react";

type AnalyticsSection = "compare" | "net_worth" | "pacing" | "reports" | "spending" | "insights";
type SpendingPeriod = "30d" | "this_month" | "all";

const SECTION_TABS: Array<{ value: AnalyticsSection; label: string; icon: React.ReactNode }> = [
  { value: "compare", label: "Compare", icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
  { value: "net_worth", label: "Net Worth", icon: <Landmark className="w-3.5 h-3.5" /> },
  { value: "pacing", label: "Safe-to-Spend", icon: <Sparkles className="w-3.5 h-3.5" /> },
  { value: "reports", label: "Reports", icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  { value: "spending", label: "Spending", icon: <PieChart className="w-3.5 h-3.5" /> },
  { value: "insights", label: "Insights", icon: <Lightbulb className="w-3.5 h-3.5" /> },
];

const SPENDING_PERIOD_OPTIONS: Array<{ value: SpendingPeriod; label: string }> = [
  { value: "30d", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "all", label: "All Time" },
];

export const AnalyticsPage: React.FC = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { workspace } = useWorkspace();
  const [activeTab, setActiveTab] = useState<AnalyticsSection>("net_worth");
  const [period, setPeriod] = useState<SpendingPeriod>("30d");

  const now = new Date();
  let fromDate = "";
  const toDate = localDateString(now);

  if (period === "30d") {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    fromDate = localDateString(d);
  } else if (period === "this_month") {
    fromDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  }

  const currency = workspace?.reporting_currency || "USD";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Analytics")}
        subtitle={t("Review net worth history, safe-to-spend liquidity, financial statements, and deterministic insights.")}
        icon={<BarChart3 className="w-5 h-5" />}
        actions={
          <SegmentedControl
            ariaLabel={t("Analytics sections")}
            options={SECTION_TABS.map((tab) => ({ ...tab, label: t(tab.label) }))}
            value={activeTab}
            onChange={setActiveTab}
          />
        }
      />

      {activeTab === "compare" && <PeriodComparePanel currency={currency} />}

      {activeTab === "net_worth" && (
        <div className="space-y-6">
          <NetWorthCard currency={currency} />
          <NetWorthChart currency={currency} />
        </div>
      )}

      {activeTab === "pacing" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7">
              <SafeToSpendCard currency={currency} />
            </div>
            <div className="xl:col-span-5">
              <DailyAllowanceCard currency={currency} />
            </div>
          </div>
          <RecurringObligationsPanel currency={currency} />
        </div>
      )}

      {activeTab === "reports" && (
        <ReportsView
          currency={currency}
          onInspectCategory={() => navigate("/app/transactions")}
        />
      )}

      {activeTab === "insights" && <SmartInsightsPanel />}

      {activeTab === "spending" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">
              {t("Period:")} <span className="font-mono text-[var(--text)]">{fromDate || t("All history")} → {toDate}</span>
            </p>
            <SegmentedControl
              ariaLabel={t("Spending analysis period")}
              options={SPENDING_PERIOD_OPTIONS.map((opt) => ({ ...opt, label: t(opt.label) }))}
              value={period}
              onChange={setPeriod}
              size="xs"
            />
          </div>

          <SpendingByTagCard
            from={fromDate || undefined}
            to={toDate}
            currency={currency}
          />
        </div>
      )}
    </div>
  );
};
