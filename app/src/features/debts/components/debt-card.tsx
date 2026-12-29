import React from "react";
import {
  CreditCard,
  ArrowDownRight,
  Pencil,
  Percent,
  Archive,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Building2,
} from "lucide-react";
import { Liability } from "../api/debts-api";
import {
  Button,
  Card,
  CardContent,
  IconButton,
  ProgressIndicator,
  StatusBadge,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

const LIABILITY_TYPE_LABELS: Record<string, string> = {
  personal_loan: "personal loan",
  student_loan: "student loan",
  credit_card: "credit card",
  mortgage: "mortgage",
  family_loan: "family loan",
  other: "other",
};

const INTEREST_TYPE_LABELS: Record<string, string> = {
  simple: "simple",
  compound: "compound",
  fixed: "fixed",
  variable: "variable",
  none: "none",
};

interface DebtCardProps {
  liability: Liability;
  isSelected?: boolean;
  onSelect?: (liability: Liability) => void;
  onRepay?: (liability: Liability) => void;
  onEdit?: (liability: Liability) => void;
  onAccrueInterest?: (liability: Liability) => void;
  onArchive?: (liability: Liability) => void;
  onRestore?: (liability: Liability) => void;
}

export const DebtCard: React.FC<DebtCardProps> = ({
  liability,
  isSelected = false,
  onSelect,
  onRepay,
  onEdit,
  onAccrueInterest,
  onArchive,
  onRestore,
}) => {
  const { t } = useI18n();
  const isPaidOff =
    liability.status === "paid_off" || liability.outstanding_principal_minor <= 0;
  const isLend = liability.direction === "lend";
  const isFriendlyZero =
    !liability.interest_rate ||
    parseFloat(liability.interest_rate) === 0 ||
    liability.interest_type === "none";
  const liabilityTypeLabel = LIABILITY_TYPE_LABELS[liability.liability_type]
    ? t(LIABILITY_TYPE_LABELS[liability.liability_type])
    : liability.liability_type.replace(/_/g, " ");
  const interestTypeLabel = INTEREST_TYPE_LABELS[liability.interest_type]
    ? t(INTEREST_TYPE_LABELS[liability.interest_type])
    : liability.interest_type;

  return (
    <Card
      onClick={() => onSelect?.(liability)}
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
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] border ${
                isPaidOff
                  ? "border-[var(--positive-border)] bg-[var(--positive-bg)] text-[var(--positive)]"
                  : isLend
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--negative-border)] bg-[var(--negative-bg)] text-[var(--negative)]"
              }`}
            >
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-[15px] text-[var(--text)] truncate">
                  {liability.name}
                </h3>
                <StatusBadge tone={isLend ? "positive" : "warning"}>
                  {isLend ? t("Lent (Owed to Me)") : t("Borrowed (I Owe)")}
                </StatusBadge>
                {isFriendlyZero ? (
                  <StatusBadge tone="neutral">{t("0% Friendly")}</StatusBadge>
                ) : (
                  <StatusBadge tone="warning" className="font-tabular">
                    {t("{rate}% APR", { rate: parseFloat(liability.interest_rate!) })}
                  </StatusBadge>
                )}
              </div>

              <div className="flex items-center gap-2 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                <span className="capitalize">
                  {liabilityTypeLabel}
                </span>
                {liability.lender && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                      <Building2 className="w-3 h-3" />
                      {liability.lender}
                    </span>
                  </>
                )}
                {liability.next_due_date && !isPaidOff && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-tabular">
                      <Calendar className="w-3 h-3" />
                      {t("Due {date}", { date: liability.next_due_date })}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {isPaidOff && (
            <span
              data-testid="paid-off-pill"
              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--positive-border)] bg-[var(--positive-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--positive)] shrink-0"
            >
              <CheckCircle2 className="w-3 h-3" />
              {t("Paid Off")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {isLend ? t("Still Owed to Me") : t("Outstanding")}
            </div>
            <div
              className={`mt-0.5 text-base font-bold font-tabular ${
                isPaidOff ? "text-[var(--positive)]" : "text-[var(--text)]"
              }`}
            >
              {liability.outstanding_principal}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">{liability.currency}</div>
          </div>

          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {isLend ? t("Returned") : t("Principal Paid")}
            </div>
            <div className="mt-0.5 text-sm font-semibold font-tabular text-[var(--positive)]">
              {liability.paid_principal} {liability.currency}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {isLend ? t("Amount Lent") : t("Original Loan")}
            </div>
            <div className="mt-0.5 text-xs font-medium font-tabular text-[var(--text-secondary)]">
              {liability.original_principal} {liability.currency}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold font-tabular text-[var(--text)]">
              {t("{percent}% repaid", { percent: liability.progress_percent.toFixed(1) })}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] capitalize">
              {isFriendlyZero
                ? t("No interest (friendly)")
                : t("Interest: {type}", { type: interestTypeLabel })}
            </span>
          </div>
          <ProgressIndicator
            value={liability.progress_percent}
            max={100}
            tone={isPaidOff || isLend ? "positive" : "accent"}
            label={t("{name} payoff progress", { name: liability.name })}
            height="md"
          />
        </div>

        <div
          className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] flex-wrap"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            {!isPaidOff && !liability.is_archived && onRepay && (
              <Button
                data-testid={`repay-btn-${liability.id}`}
                variant="primary"
                size="sm"
                onClick={() => onRepay(liability)}
                leftIcon={<ArrowDownRight className="w-3.5 h-3.5" />}
              >
                {isLend ? t("Record Return") : t("Record Repayment")}
              </Button>
            )}
            {onEdit && !liability.is_archived && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEdit(liability)}
                leftIcon={<Pencil className="w-3.5 h-3.5" />}
              >
                {t("Edit")}
              </Button>
            )}
            {onAccrueInterest && !isPaidOff && !liability.is_archived && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onAccrueInterest(liability)}
                leftIcon={<Percent className="w-3.5 h-3.5" />}
              >
                {t("Interest")}
              </Button>
            )}
          </div>

          <div>
            {liability.is_archived ? (
              onRestore && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onRestore(liability)}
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
                  aria-label={t("Archive {name}", { name: liability.name })}
                  title={t("Archive liability")}
                  onClick={() => onArchive(liability)}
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
