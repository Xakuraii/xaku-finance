import React from "react";
import {
  PiggyBank,
  Plus,
  Pencil,
  Archive,
  RotateCcw,
  BookmarkCheck,
  Landmark,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import { SavingsGoal } from "../api/savings-api";
import { formatMoney } from "@/lib/money";
import {
  Button,
  Card,
  CardContent,
  IconButton,
  ProgressIndicator,
  StatusBadge,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface SavingsGoalCardProps {
  goal: SavingsGoal;
  isSelected?: boolean;
  onSelect?: (goal: SavingsGoal) => void;
  onContribute?: (goal: SavingsGoal) => void;
  onEdit?: (goal: SavingsGoal) => void;
  onArchive?: (goal: SavingsGoal) => void;
  onRestore?: (goal: SavingsGoal) => void;
}

export const SavingsGoalCard: React.FC<SavingsGoalCardProps> = ({
  goal,
  isSelected = false,
  onSelect,
  onContribute,
  onEdit,
  onArchive,
  onRestore,
}) => {
  const { t } = useI18n();
  const minorUnit = goal.minor_unit ?? 2;
  const remainingMinor = Math.max(0, goal.target_amount_minor - goal.current_amount_minor);
  const progressTone = goal.is_overfunded
    ? "positive"
    : goal.status === "paused"
    ? "warning"
    : "accent";

  const isEarmark = goal.strategy === "earmark";
  const effectiveMethod =
    goal.saving_method || (goal.strategy === "linked_account" ? "bank_savings" : "earmark");
  const hasLoss = (goal.lost_amount_minor ?? 0) > 0;

  return (
    <Card
      onClick={() => onSelect?.(goal)}
      className={
        isSelected
          ? "border-[var(--accent-border)] ring-1 ring-[var(--accent-soft)] transition-colors cursor-pointer"
          : onSelect
          ? "hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          : undefined
      }
    >
      <CardContent className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <PiggyBank className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-[15px] text-[var(--text)] truncate">
                  {goal.name}
                </h3>
                {goal.status === "paused" && <StatusBadge tone="warning">{t("Paused")}</StatusBadge>}
                {goal.status === "achieved" && (
                  <StatusBadge tone="positive">{t("Achieved")}</StatusBadge>
                )}
              </div>

              <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {effectiveMethod === "piggy_bank" ? (
                    <>
                      <PiggyBank className="w-3 h-3 text-[var(--warning)]" />
                      {t("Piggy Bank")}
                    </>
                  ) : effectiveMethod === "bank_savings" ? (
                    <>
                      <Landmark className="w-3 h-3 text-[var(--accent-text)]" />
                      {goal.bank_fee_percent
                        ? t("Bank Savings · {pct}% fee", { pct: goal.bank_fee_percent })
                        : t("Bank Savings")}
                    </>
                  ) : (
                    <>
                      <BookmarkCheck className="w-3 h-3 text-[var(--info)]" />
                      {t("Goal Promise")}
                    </>
                  )}
                </span>
                {goal.funding_mode === "direct_opening" && (
                  <span className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                    {t("Pre-app")}
                  </span>
                )}
                {hasLoss && (
                  <span className="rounded-[var(--radius-sm)] border border-[var(--negative-border)] bg-[var(--negative-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--negative)] font-tabular">
                    {t("Fee/Loss: {amount}", { amount: goal.lost_amount ?? "0" })}
                  </span>
                )}
                {goal.linked_account_name && (
                  <span className="truncate">{goal.linked_account_name}</span>
                )}
                {goal.target_date && (
                  <span className="inline-flex items-center gap-1 font-tabular">
                    <Calendar className="w-3 h-3" />
                    {goal.target_date}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {goal.is_overfunded && (
              <span
                data-testid="overfunded-pill"
                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)] font-tabular"
              >
                <AlertTriangle className="w-3 h-3" />
                {t("+{amount} Over", {
                  amount: formatMoney(goal.overfunded_amount_minor, goal.currency, "en-US", minorUnit),
                })}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Saved")}
            </div>
            <div className="mt-0.5 text-base font-bold font-tabular text-[var(--text)]">
              {goal.current_amount}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">{goal.currency}</div>
          </div>

          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Remaining")}
            </div>
            <div className="mt-0.5 text-sm font-semibold font-tabular text-[var(--text)]">
              {formatMoney(remainingMinor, goal.currency, "en-US", minorUnit)}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {t("Target Goal")}
            </div>
            <div className="mt-0.5 text-xs font-medium font-tabular text-[var(--text-secondary)]">
              {t("Target: {amount} {currency}", {
                amount: goal.target_amount,
                currency: goal.currency,
              })}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold font-tabular text-[var(--text)]">
              {t("{percent}% funded", { percent: goal.progress_percent.toFixed(1) })}
            </span>
            {goal.unallocated_capacity > 0 && (
              <span className="text-[11px] text-[var(--text-muted)] font-tabular">
                {t("Capacity: {amount} available", {
                  amount: formatMoney(goal.unallocated_capacity, goal.currency, "en-US", minorUnit),
                })}
              </span>
            )}
          </div>
          <ProgressIndicator
            value={goal.progress_percent}
            max={100}
            tone={progressTone}
            label={t("{name} savings progress", { name: goal.name })}
            height="md"
          />
        </div>

        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          {isEarmark
            ? t(
                "Reserved inside a shared account balance without altering net worth or physical transfers."
              )
            : t(
                "Funded against its designated account allocation; contributions remain separate from Safe-to-Spend."
              )}
        </p>

        <div
          className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            {!goal.is_archived && onContribute && (
              <Button
                data-testid={`contribute-btn-${goal.id}`}
                variant="primary"
                size="sm"
                onClick={() => onContribute(goal)}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                {t("Contribute")}
              </Button>
            )}
            {onEdit && !goal.is_archived && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEdit(goal)}
                leftIcon={<Pencil className="w-3.5 h-3.5" />}
              >
                {t("Edit")}
              </Button>
            )}
          </div>

          <div>
            {goal.is_archived ? (
              onRestore && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onRestore(goal)}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  {t("Restore")}
                </Button>
              )
            ) : (
              onArchive && (
                <IconButton
                  variant="ghost"
                  size="sm"
                  aria-label={t("Archive {name}", { name: goal.name })}
                  title={t("Archive goal")}
                  onClick={() => onArchive(goal)}
                  className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                >
                  <Archive className="w-4 h-4" />
                </IconButton>
              )
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
