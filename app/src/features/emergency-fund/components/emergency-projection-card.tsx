import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, Calendar, Calculator } from "lucide-react";
import {
  EmergencyFundStatus,
  getEmergencyFundProjection,
} from "../api/emergency-fund-api";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { FinancialLineAreaChart } from "@/components/charts";
import { useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

interface EmergencyProjectionCardProps {
  status: EmergencyFundStatus;
}

export const EmergencyProjectionCard: React.FC<EmergencyProjectionCardProps> = ({
  status,
}) => {
  const { t } = useI18n();
  const { usdToKhrRate } = useCurrency();
  const [monthlyInput, setMonthlyInput] = useState("200");

  const sanitizedAmount = useMemo(() => {
    const val = parseFloat(monthlyInput);
    return !Number.isNaN(val) && val > 0 ? val.toFixed(2) : "0.00";
  }, [monthlyInput]);

  const isPositive = parseFloat(sanitizedAmount) > 0;

  const { data: projection, isLoading } = useQuery({
    queryKey: ["emergency-fund-projection", sanitizedAmount],
    queryFn: () => getEmergencyFundProjection(sanitizedAmount),
    enabled: isPositive && status.remaining_target_minor > 0,
  });

  const trajectory = useMemo(() => {
    if (!projection || !projection.months_to_target || projection.months_to_target <= 0) {
      return null;
    }
    const months = projection.months_to_target;
    const current = status.current_savings_minor / 100;
    const target = status.target_amount_minor / 100;
    const monthly = projection.monthly_contribution_minor / 100;
    if (monthly <= 0 || current >= target) return null;

    const steps = Math.min(months, 12);
    const stepSize = months / steps;
    const labels = [t("Now")];
    const projected = [current];
    const targetLine = [target];

    for (let i = 1; i <= steps; i++) {
      const m = Math.round(i * stepSize);
      labels.push(t("+{months}m", { months: m }));
      projected.push(Math.min(target, Math.round((current + monthly * m) * 100) / 100));
      targetLine.push(target);
    }

    return { labels, projected, targetLine };
  }, [projection, status.current_savings_minor, status.target_amount_minor, t]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent-text)]" />
              {t("Runway Projection Simulator")}
            </CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Estimate time to full {months}-month funding", {
                months: status.target_months,
              })}
            </p>
          </div>
          {projection?.projected_completion_date && (
            <StatusBadge tone="accent" icon={<Calendar className="w-3 h-3" />}>
              {t("Est. {date}", { date: projection.projected_completion_date })}
            </StatusBadge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Field label={t("Monthly Reserve Contribution ({currency})", { currency: status.currency })}>
          {({ id, describedBy }) => (
            <div className="relative">
              <Calculator className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                step="10"
                min="0"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                placeholder="200.00"
                className="pl-9 font-mono"
              />
            </div>
          )}
        </Field>

        {status.remaining_target_minor <= 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--positive-border)] bg-[var(--positive-bg)] p-4 text-xs text-[var(--positive)] font-medium">
            {t("Your emergency fund currently meets or exceeds its {months}-month target.", {
              months: status.target_months,
            })}
          </div>
        ) : !isPositive ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 text-xs text-[var(--text-muted)]">
            {t("Enter a positive monthly contribution to estimate your completion date.")}
          </div>
        ) : isLoading ? (
          <Skeleton className="h-28" />
        ) : projection ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Estimated Timeline")}
                </div>
                <div className="mt-1 text-lg font-bold font-tabular text-[var(--accent-text)]">
                  {projection.months_to_target !== null
                    ? t("{months} months", { months: projection.months_to_target })
                    : "—"}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {projection.days_to_target !== null
                    ? t("~{days} days remaining", { days: projection.days_to_target })
                    : ""}
                </div>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Target Completion")}
                </div>
                <div className="mt-1 text-sm font-semibold font-tabular text-[var(--text)]">
                  {projection.projected_completion_date ?? t("N/A")}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {t("Linear monthly contribution")}
                </div>
              </div>
            </div>

            {trajectory && (
              <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">
                    {t("Estimated Reserve Trajectory")}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {t("Dashed = projected pace")}
                  </span>
                </div>
                <FinancialLineAreaChart
                  labels={trajectory.labels}
                  series={[
                    {
                      key: "projected",
                      label: t("Estimated Reserve"),
                      color: "var(--chart-1)",
                      dashed: true,
                      values: trajectory.projected,
                    },
                    {
                      key: "target",
                      label: t("{months}-Month Target", { months: status.target_months }),
                      color: "var(--chart-2)",
                      values: trajectory.targetLine,
                    },
                  ]}
                  currency={status.currency}
                  currencyMode="USD"
                  usdToKhrRate={usdToKhrRate}
                  height={168}
                  ariaLabel={t("Emergency fund projected reserve trajectory")}
                  formatLabel={(raw) => raw}
                />
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
};
