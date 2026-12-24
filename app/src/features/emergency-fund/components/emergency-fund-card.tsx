import React from "react";
import {
  Shield,
  SlidersHorizontal,
  AlertTriangle,
  Landmark,
  Target,
  Activity,
} from "lucide-react";
import { EmergencyFundStatus } from "../api/emergency-fund-api";
import {
  Button,
  Card,
  CardContent,
  ProgressIndicator,
  ProgressTone,
  StatusBadge,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface EmergencyFundCardProps {
  status: EmergencyFundStatus;
  onConfigure: () => void;
}

export const EmergencyFundCard: React.FC<EmergencyFundCardProps> = ({
  status,
  onConfigure,
}) => {
  const { t } = useI18n();
  const isFunded = status.progress_percent >= 100;
  const tone: ProgressTone = isFunded
    ? "positive"
    : status.progress_percent >= 50
    ? "accent"
    : "warning";

  const coverageMonths =
    status.monthly_essential_expense_minor > 0
      ? (status.current_savings_minor / status.monthly_essential_expense_minor).toFixed(1)
      : "0.0";

  const sourceLabel = status.designated_account_name
    ? t("Account: {name}", { name: status.designated_account_name })
    : status.designated_goal_name
    ? t("Savings Goal: {name}", { name: status.designated_goal_name })
    : t("No backing account or goal designated");

  return (
    <Card>
      <CardContent className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--text)]">
                {t("Emergency Fund Safety Net")}
              </h2>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span
                  data-testid="expense-source-badge"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  <Activity className="w-3 h-3 text-[var(--accent-text)]" />
                  {status.is_override ? t("Manual Override") : t("90-Day Lookback")}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {t("Target: {months} months essential living costs", {
                    months: status.target_months,
                  })}
                </span>
              </div>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onConfigure}
            leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          >
            {t("Configure")}
          </Button>
        </div>

        {status.has_earmark_conflict && (
          <div
            data-testid="conflict-alert"
            className="rounded-[var(--radius-md)] border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3.5 text-xs text-[var(--warning)] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">{t("Shared Balance Overlap Detected")}</div>
              <p className="mt-0.5 leading-relaxed opacity-90">
                {status.conflict_details ||
                  t(
                    "The designated emergency account also carries earmarked savings goals. Verify available liquidity."
                  )}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Current Reserve")}
            </div>
            <div className="mt-1 text-2xl font-bold font-tabular text-[var(--text)]">
              ${status.current_savings}
            </div>
            <div className="text-xs text-[var(--text-muted)] font-tabular mt-0.5">
              {t("of ${amount} target", { amount: status.target_amount })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Estimated Coverage")}
            </div>
            <div className="mt-1 text-2xl font-bold font-tabular text-[var(--accent-text)]">
              {t("{months} mo", { months: coverageMonths })}
            </div>
            <div className="text-xs text-[var(--text-muted)] font-tabular mt-0.5">
              {t("Goal: {months} months", { months: status.target_months })}
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Monthly Essentials")}
            </div>
            <div className="mt-1 text-lg font-semibold font-tabular text-[var(--text)]">
              {t("${amount}/mo", { amount: status.monthly_essential_expense })}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              {status.is_override
                ? t("Computed: ${amount}/mo", { amount: status.computed_monthly_expense })
                : t("Avg across last {days} days", { days: status.lookback_days })}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold font-tabular text-[var(--text)]">
              {status.progress_percent.toFixed(1)}%
            </span>
            <span className="font-tabular text-[var(--text-muted)]">
              {t("Remaining needed: ${amount}", { amount: status.remaining_target })}
            </span>
          </div>
          <ProgressIndicator
            value={status.progress_percent}
            max={100}
            tone={tone}
            label={t("Emergency fund coverage progress")}
            height="lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
          <div className="flex items-start gap-2">
            <Landmark className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[var(--text)]">{t("Backing Liquidity")}</div>
              <div className="text-[var(--text-muted)] mt-0.5">{sourceLabel}</div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Target className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[var(--text)]">{t("Essential Baseline")}</div>
              <div className="text-[var(--text-muted)] mt-0.5">
                {status.is_override
                  ? t("Using your custom manual monthly essential expense override.")
                  : t("Derived from essential spending transactions over the past {days} days.", {
                      days: status.lookback_days,
                    })}
              </div>
            </div>
          </div>
        </div>

        {isFunded && (
          <StatusBadge tone="positive">
            {t("Full {months}-month safety net funded", { months: status.target_months })}
          </StatusBadge>
        )}
      </CardContent>
    </Card>
  );
};
