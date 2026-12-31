import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Lock,
  Archive,
  Pencil,
} from "lucide-react";
import { Budget, HealthStatus } from "../types";
import { archiveBudget, closeBudgetPeriod } from "../api/budgets-api";
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  ProgressIndicator,
  ProgressTone,
  StatusBadge,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface BudgetCardProps {
  budget: Budget;
  onEdit?: (budget: Budget) => void;
}

const STATUS_BADGE_MAP: Record<
  HealthStatus,
  {
    label: string;
    tone: "positive" | "warning" | "negative" | "neutral";
    progressTone: ProgressTone;
    Icon: React.ElementType;
  }
> = {
  on_track: {
    label: "On Track",
    tone: "positive",
    progressTone: "positive",
    Icon: CheckCircle2,
  },
  warning: {
    label: "Warning",
    tone: "warning",
    progressTone: "warning",
    Icon: AlertTriangle,
  },
  alert: {
    label: "Near Limit",
    tone: "warning",
    progressTone: "warning",
    Icon: AlertCircle,
  },
  over_budget: {
    label: "Over Budget",
    tone: "negative",
    progressTone: "negative",
    Icon: AlertCircle,
  },
};

export const BudgetCard: React.FC<BudgetCardProps> = ({ budget, onEdit }) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [confirmAction, setConfirmAction] = useState<"close" | "archive" | null>(null);

  const period = budget.current_period;
  const spentPct = period ? Math.round(period.spent_percentage * 10) / 10 : 0;
  const health: HealthStatus = period?.health_status || "on_track";
  const statusInfo = STATUS_BADGE_MAP[health];
  const StatusIcon = statusInfo.Icon;

  const isOver = health === "over_budget" || (period ? period.remaining_minor < 0 : false);
  const hasRolloverIn = period ? period.rollover_in_minor > 0 : false;

  const closePeriodMutation = useMutation({
    mutationFn: () => closeBudgetPeriod(budget.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget-overview"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setConfirmAction(null);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveBudget(budget.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget-overview"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setConfirmAction(null);
    },
  });

  const periodLabel = period
    ? `${period.period_start} – ${period.period_end}`
    : t("{periodType} cycle", { periodType: t(budget.period_type) });

  return (
    <>
      <Card
        data-testid={`budget-card-${budget.id}`}
        className={isOver ? "border-[var(--negative-border)]" : undefined}
      >
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-[15px] text-[var(--text)] truncate">
                  {budget.name}
                </h3>
                {budget.is_flexible && (
                  <StatusBadge tone="accent" className="text-[10px]">
                    {t("Flexible")}
                  </StatusBadge>
                )}
                {budget.is_archived && (
                  <StatusBadge tone="neutral" className="text-[10px]">
                    {t("Archived")}
                  </StatusBadge>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mt-1 flex-wrap">
                <span className="font-medium text-[var(--text-secondary)]">
                  {budget.category.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{t(budget.period_type)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-tabular">{periodLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <StatusBadge
                data-testid={`badge-${health.replace(/_/g, "-")}`}
                tone={statusInfo.tone}
                icon={<StatusIcon className="w-3 h-3" />}
              >
                {t(statusInfo.label)}
              </StatusBadge>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 min-h-[22px]">
            <div className="flex items-center gap-2 flex-wrap">
              {hasRolloverIn && period && (
                <span
                  data-testid="rollover-pill"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)] font-tabular"
                >
                  <Sparkles className="w-3 h-3" />
                  {t("+{amount} {currency} rollover", {
                    amount: period.rollover_in,
                    currency: budget.currency,
                  })}
                </span>
              )}
              {!hasRolloverIn && budget.rollover_enabled && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <Sparkles className="w-3 h-3 text-[var(--accent-text)]" />
                  {t("Rollover enabled")}
                </span>
              )}
            </div>

            <span
              className={`text-xs font-semibold font-tabular ${
                isOver ? "text-[var(--negative)]" : "text-[var(--text-secondary)]"
              }`}
            >
              {t("{percent}% used", { percent: spentPct.toFixed(1) })}
            </span>
          </div>

          <ProgressIndicator
            value={spentPct}
            max={100}
            tone={statusInfo.progressTone}
            label={t("{name} budget utilization", { name: budget.name })}
            showThresholdTicks
            height="md"
          />

          {period ? (
            <div className="grid grid-cols-3 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Allocated")}
                </div>
                <div className="mt-0.5 text-sm font-semibold font-tabular text-[var(--text)]">
                  {period.total_available} {budget.currency}
                </div>
                {hasRolloverIn && (
                  <div className="text-[10px] text-[var(--text-muted)] font-tabular">
                    {t("Base {amount}", { amount: period.base_amount })}
                  </div>
                )}
              </div>

              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {t("Spent")}
                </div>
                <div
                  className={`mt-0.5 text-sm font-bold font-tabular ${
                    isOver ? "text-[var(--negative)]" : "text-[var(--text)]"
                  }`}
                >
                  {period.spent}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">{budget.currency}</div>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {isOver ? t("Exceeded") : t("Remaining")}
                </div>
                <div
                  className={`mt-0.5 text-sm font-semibold font-tabular ${
                    isOver ? "text-[var(--negative)]" : "text-[var(--positive)]"
                  }`}
                >
                  {isOver
                    ? t("{amount} {currency} over", {
                        amount: period.remaining,
                        currency: budget.currency,
                      })
                    : t("{amount} {currency} left", {
                        amount: period.remaining,
                        currency: budget.currency,
                      })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs text-[var(--text-muted)] flex items-center justify-between">
              <span>{t("Target Base Limit")}</span>
              <span className="font-tabular font-semibold text-[var(--text)]">
                {budget.base_amount} {budget.currency}
              </span>
            </div>
          )}

          {!budget.is_archived && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5">
                {onEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEdit(budget)}
                    leftIcon={<Pencil className="w-3.5 h-3.5" />}
                  >
                    {t("Edit")}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmAction("close")}
                  leftIcon={<Lock className="w-3.5 h-3.5" />}
                >
                  {t("Close Period")}
                </Button>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmAction("archive")}
                className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                leftIcon={<Archive className="w-3.5 h-3.5" />}
              >
                {t("Archive")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmAction === "close"}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={t('Close current period for "{name}"?', { name: budget.name })}
        description={t(
          "Closing this period finalizes its spending record and calculates any eligible rollover balance into a new period."
        )}
        confirmLabel={t("Close Period")}
        tone="primary"
        loading={closePeriodMutation.isPending}
        onConfirm={() => closePeriodMutation.mutate()}
      />

      <ConfirmDialog
        open={confirmAction === "archive"}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={t('Archive budget "{name}"?', { name: budget.name })}
        description={t(
          "Archived budgets are excluded from Safe-to-Spend calculations and active monthly tracking. Historical transactions remain untouched."
        )}
        confirmLabel={t("Archive Budget")}
        tone="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />
    </>
  );
};
