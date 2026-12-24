import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calendar, TrendingUp, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import {
  SavingsGoal,
  fetchSavingsContributions,
  fetchSavingsProjection,
} from "../api/savings-api";
import { formatMoney } from "@/lib/money";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { FinancialLineAreaChart, parseNullableNumber } from "@/components/charts";
import { useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

interface GoalProjectionCardProps {
  goal: SavingsGoal | null;
}

export const GoalProjectionCard: React.FC<GoalProjectionCardProps> = ({ goal }) => {
  const { t } = useI18n();
  const { usdToKhrRate } = useCurrency();

  const { data: projection, isLoading: loadingProj } = useQuery({
    queryKey: ["savings-projection", goal?.id],
    queryFn: () => fetchSavingsProjection(goal!.id),
    enabled: Boolean(goal?.id),
  });

  const { data: contributions = [], isLoading: loadingContrib } = useQuery({
    queryKey: ["savings-contributions", goal?.id],
    queryFn: () => fetchSavingsContributions(goal!.id),
    enabled: Boolean(goal?.id),
  });

  const trajectory = useMemo(() => {
    if (!goal || !projection) return null;
    const months = projection.months_remaining;
    const reqMonthly = parseNullableNumber(projection.required_monthly_contribution);
    const divisor = 10 ** (goal.minor_unit ?? 2);
    const current = goal.current_amount_minor / divisor;
    const target = goal.target_amount_minor / divisor;
    if (!months || months <= 0 || !reqMonthly || reqMonthly <= 0 || current >= target) {
      return null;
    }

    const stepCount = Math.min(months, 12);
    const stepSize = months / stepCount;
    const labels: string[] = [t("Now")];
    const projected: number[] = [current];
    const targetLine: number[] = [target];

    for (let i = 1; i <= stepCount; i++) {
      const m = Math.round(i * stepSize);
      labels.push(t("+{months}m", { months: m }));
      projected.push(Math.min(target, Math.round((current + reqMonthly * m) * 100) / 100));
      targetLine.push(target);
    }
    return { labels, projected, targetLine };
  }, [goal, projection, t]);

  if (!goal) {
    return (
      <Card>
        <CardContent className="p-5">
          <EmptyState
            icon={<TrendingUp className="w-6 h-6" />}
            title={t("Select a savings goal")}
            description={t(
              "Choose a goal on the left to inspect its monthly contribution target, estimated trajectory, and activity log."
            )}
          />
        </CardContent>
      </Card>
    );
  }

  const minorUnit = goal.minor_unit ?? 2;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {t("{name} Projection", { name: goal.name })}
            </CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Required pace & earmark/transfer ledger")}
            </p>
          </div>
          {projection?.target_date && (
            <StatusBadge tone="neutral" icon={<Calendar className="w-3 h-3" />}>
              {t("Target {date}", { date: projection.target_date })}
            </StatusBadge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {loadingProj ? (
          <Skeleton className="h-32" />
        ) : projection ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t("Required Monthly")}
              </div>
              <div className="mt-1 text-base font-bold font-tabular text-[var(--accent-text)]">
                {projection.required_monthly_contribution
                  ? `${projection.required_monthly_contribution} ${projection.currency}`
                  : t("Flexible")}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {projection.months_remaining !== null
                  ? t("{count} months remaining", { count: projection.months_remaining })
                  : t("No target deadline")}
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t("Remaining Gap")}
              </div>
              <div className="mt-1 text-base font-bold font-tabular text-[var(--text)]">
                {formatMoney(
                  Math.max(0, projection.remaining_amount_minor),
                  projection.currency,
                  "en-US",
                  minorUnit
                )}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {projection.projected_completion_date
                  ? t("Est. finish: {date}", { date: projection.projected_completion_date })
                  : t("Set target date for estimate")}
              </div>
            </div>
          </div>
        ) : null}

        {trajectory && (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text)]">
                {t("Estimated Savings Trajectory")}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {t("Dashed = linear projection")}
              </span>
            </div>
            <FinancialLineAreaChart
              labels={trajectory.labels}
              series={[
                {
                  key: "projected",
                  label: t("Estimated Balance (Projected)"),
                  color: "var(--chart-1)",
                  dashed: true,
                  values: trajectory.projected,
                },
                {
                  key: "target",
                  label: t("Goal Target"),
                  color: "var(--chart-2)",
                  dashed: false,
                  values: trajectory.targetLine,
                },
              ]}
              currency={goal.currency}
              currencyMode="USD"
              usdToKhrRate={usdToKhrRate}
              height={176}
              ariaLabel={t("{name} projected savings trajectory", { name: goal.name })}
              formatLabel={(raw) => raw}
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("Recent Activity ({count})", { count: contributions.length })}
            </h4>
          </div>

          {loadingContrib ? (
            <Skeleton className="h-24" />
          ) : contributions.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
              {t("No earmarks, transfers, or withdrawals recorded yet for this goal.")}
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {contributions.slice(0, 8).map((c) => {
                const isWithdrawal = c.kind === "withdrawal";
                const kindLabel =
                  c.kind === "earmark"
                    ? t("Reserved Earmark")
                    : c.kind === "transfer_in"
                    ? t("Transferred Money")
                    : c.kind === "withdrawal"
                    ? t("Withdrawal")
                    : t("Adjustment");
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-[var(--text)]">
                        {isWithdrawal ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--negative)] shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--positive)] shrink-0" />
                        )}
                        <span>{kindLabel}</span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {c.occurred_on} · {c.account_name}
                        {c.note ? ` · ${c.note}` : ""}
                      </div>
                    </div>
                    <span
                      className={`font-tabular font-semibold shrink-0 ${
                        isWithdrawal ? "text-[var(--negative)]" : "text-[var(--positive)]"
                      }`}
                    >
                      {isWithdrawal ? "-" : "+"}
                      {c.amount} {c.currency}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
