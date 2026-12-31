import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TrendingDown, Calendar, Calculator } from "lucide-react";
import {
  Liability,
  fetchDebtProjection,
  fetchDebtRepayments,
} from "../api/debts-api";
import { formatMoney } from "@/lib/money";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Field,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { FinancialLineAreaChart, StackedComparisonBar } from "@/components/charts";
import { useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

interface DebtProjectionCardProps {
  liability: Liability | null;
}

export const DebtProjectionCard: React.FC<DebtProjectionCardProps> = ({ liability }) => {
  const { t } = useI18n();
  const { usdToKhrRate } = useCurrency();
  const [monthlyInput, setMonthlyInput] = useState("");

  const trimmedMonthly = monthlyInput.trim() || undefined;

  const { data: projection, isLoading: loadingProj } = useQuery({
    queryKey: ["debt-projection", liability?.id, trimmedMonthly ?? "default"],
    queryFn: () => fetchDebtProjection(liability!.id, trimmedMonthly),
    enabled: Boolean(liability?.id),
  });

  const { data: repayments = [], isLoading: loadingRepayments } = useQuery({
    queryKey: ["debt-repayments", liability?.id],
    queryFn: () => fetchDebtRepayments(liability!.id),
    enabled: Boolean(liability?.id),
  });

  const minorUnit = liability?.minor_unit ?? 2;
  const divisor = 10 ** minorUnit;

  const payoffCurve = useMemo(() => {
    if (!liability || !projection) return null;
    const months = projection.estimated_months_to_payoff;
    const monthlyMinor = projection.monthly_payment_minor;
    const outstanding = liability.outstanding_principal_minor / divisor;
    if (!months || months <= 0 || !monthlyMinor || monthlyMinor <= 0 || outstanding <= 0) {
      return null;
    }

    const monthlyRate = liability.interest_rate ? parseFloat(liability.interest_rate) / 100 / 12 : 0;
    const monthlyPay = monthlyMinor / divisor;
    const horizon = Math.min(months, 24);
    const step = months > 24 ? Math.ceil(months / 12) : 1;

    const labels: string[] = [t("Now")];
    const balances: number[] = [Math.round(outstanding * 100) / 100];
    let bal = outstanding;

    for (let m = 1; m <= horizon; m++) {
      const interest = bal * monthlyRate;
      const principalDrop = Math.max(0, monthlyPay - interest);
      bal = Math.max(0, bal - principalDrop);
      if (m % step === 0 || m === horizon || bal === 0) {
        labels.push(t("+{months}m", { months: m }));
        balances.push(Math.round(bal * 100) / 100);
      }
      if (bal === 0) break;
    }
    return { labels, balances };
  }, [liability, projection, divisor, t]);

  const repaymentTotals = useMemo(() => {
    let principal = 0;
    let interest = 0;
    let fees = 0;
    for (const r of repayments) {
      principal += r.principal_minor;
      interest += r.interest_minor;
      fees += r.fee_minor;
    }
    return { principal, interest, fees, total: principal + interest + fees };
  }, [repayments]);

  if (!liability) {
    return (
      <Card>
        <CardContent className="p-5">
          <EmptyState
            icon={<TrendingDown className="w-6 h-6" />}
            title={t("Select a liability")}
            description={t("Choose a loan or debt on the left to model payoff scenarios, inspect remaining principal curves, and view repayment history.")}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{t("{name} Payoff", { name: liability.name })}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Payoff simulator & principal vs. interest breakdown")}
            </p>
          </div>
          {projection?.projected_payoff_date && (
            <StatusBadge tone="accent" icon={<Calendar className="w-3 h-3" />}>
              {t("Est. {date}", { date: projection.projected_payoff_date })}
            </StatusBadge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <Field label={t("Simulate Monthly Payment ({currency})", { currency: liability.currency })}>
          {({ id, describedBy }) => (
            <div className="relative">
              <Calculator className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                inputMode="decimal"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                placeholder={t("Enter monthly payment amount...")}
                className="pl-9 font-mono"
              />
            </div>
          )}
        </Field>

        {loadingProj ? (
          <Skeleton className="h-24" />
        ) : projection ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t("Est. Payoff Time")}
              </div>
              <div className="mt-1 text-base font-bold font-tabular text-[var(--accent-text)]">
                {projection.estimated_months_to_payoff !== null
                  ? t("{count} months", { count: projection.estimated_months_to_payoff })
                  : t("Enter payment")}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {projection.projected_payoff_date ?? t("Needs positive payment")}
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {t("Est. Future Interest")}
              </div>
              <div className="mt-1 text-base font-bold font-tabular text-[var(--text)]">
                {projection.total_interest_minor !== null
                  ? formatMoney(
                      projection.total_interest_minor,
                      projection.currency,
                      "en-US",
                      minorUnit
                    )
                  : "—"}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {liability.interest_rate
                  ? t("At {rate}% APR", { rate: liability.interest_rate })
                  : t("No APR set")}
              </div>
            </div>
          </div>
        ) : null}

        {payoffCurve && (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text)]">
                {t("Estimated Remaining Balance")}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">{t("Dashed = modeled payoff")}</span>
            </div>
            <FinancialLineAreaChart
              labels={payoffCurve.labels}
              series={[
                {
                  key: "remaining",
                  label: t("Estimated Balance"),
                  color: "var(--chart-expense)",
                  dashed: true,
                  values: payoffCurve.balances,
                },
              ]}
              currency={liability.currency}
              currencyMode="USD"
              usdToKhrRate={usdToKhrRate}
              height={168}
              ariaLabel={t("{name} projected payoff curve", { name: liability.name })}
              formatLabel={(raw) => raw}
            />
          </div>
        )}

        {repaymentTotals.total > 0 && (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
            <div className="text-xs font-semibold text-[var(--text)]">
              {t("Recorded Payments Breakdown")}
            </div>
            <StackedComparisonBar
              ariaLabel={t("Recorded principal, interest, and fee breakdown")}
              segments={[
                {
                  key: "principal",
                  label: t("Principal"),
                  value: repaymentTotals.principal,
                  displayValue: formatMoney(
                    repaymentTotals.principal,
                    liability.currency,
                    "en-US",
                    minorUnit
                  ),
                  color: "var(--chart-income)",
                },
                {
                  key: "interest",
                  label: t("Interest"),
                  value: repaymentTotals.interest,
                  displayValue: formatMoney(
                    repaymentTotals.interest,
                    liability.currency,
                    "en-US",
                    minorUnit
                  ),
                  color: "var(--chart-expense)",
                },
                {
                  key: "fees",
                  label: t("Fees"),
                  value: repaymentTotals.fees,
                  displayValue: formatMoney(
                    repaymentTotals.fees,
                    liability.currency,
                    "en-US",
                    minorUnit
                  ),
                  color: "var(--chart-1)",
                },
              ]}
            />
          </div>
        )}

        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("Repayment Ledger ({count})", { count: repayments.length })}
          </h4>
          {loadingRepayments ? (
            <Skeleton className="h-24" />
          ) : repayments.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
              {t("No repayments posted yet for this liability.")}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {repayments.slice(0, 8).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text)] font-tabular">{r.paid_on}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {t("P: {principal} · I: {interest} · F: {fee}", {
                        principal: r.principal_amount,
                        interest: r.interest_amount,
                        fee: r.fee_amount,
                      })}
                      {r.note ? ` · ${r.note}` : ""}
                    </div>
                  </div>
                  <span className="font-tabular font-semibold text-[var(--text)] shrink-0">
                    {r.total_amount} {r.currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
