import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, CreditCard } from "lucide-react";
import {
  archiveLiability,
  fetchLiabilities,
  Liability,
  restoreLiability,
} from "../api/debts-api";
import { getAccounts } from "@/features/accounts/api";
import { DebtCard } from "../components/debt-card";
import { DebtProjectionCard } from "../components/debt-projection-card";
import { CreateDebtDialog } from "../components/create-debt-dialog";
import { RepaymentDialog } from "../components/repayment-dialog";
import {
  AccruedInterestDialog,
  EditLiabilityDialog,
} from "../components/debt-actions-dialogs";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  MetricCard,
  PageHeader,
  SegmentedControl,
  Skeleton,
} from "@/components/ui";
import { useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { formatMoney } from "@/lib/money";

export const DebtsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { mode } = useCurrency();
  const primaryCurrency = mode === "KHR" ? "KHR" : "USD";

  const [showArchived, setShowArchived] = useState(false);
  const [selectedLiability, setSelectedLiability] = useState<Liability | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [repayTarget, setRepayTarget] = useState<Liability | null>(null);
  const [editTarget, setEditTarget] = useState<Liability | null>(null);
  const [interestTarget, setInterestTarget] = useState<Liability | null>(null);
  const [confirmArchiveTarget, setConfirmArchiveTarget] = useState<Liability | null>(null);

  const {
    data: liabilities = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["debts", showArchived],
    queryFn: () => fetchLiabilities(showArchived),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => getAccounts(false),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archiveLiability(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      setConfirmArchiveTarget(null);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => restoreLiability(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
    },
  });

  const visibleLiabilities = showArchived
    ? liabilities.filter((l) => l.is_archived)
    : liabilities.filter((l) => !l.is_archived);

  const activeLiability =
    visibleLiabilities.find((l) => l.id === selectedLiability?.id) ??
    visibleLiabilities[0] ??
    null;

  const sameCurrency = visibleLiabilities.filter((l) => l.currency === primaryCurrency);
  const minorUnit = primaryCurrency === "KHR" ? 0 : 2;
  const totalOutstandingMinor = sameCurrency.reduce(
    (sum, l) => sum + l.outstanding_principal_minor,
    0
  );
  const totalPaidMinor = sameCurrency.reduce((sum, l) => sum + l.paid_principal_minor, 0);
  const totalOriginalMinor = sameCurrency.reduce((sum, l) => sum + l.original_principal_minor, 0);
  const overallProgress =
    totalOriginalMinor > 0 ? Math.min(100, (totalPaidMinor / totalOriginalMinor) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Debts & Liabilities")}
        subtitle={t("Track loans, double-entry repayments across principal, interest, and fees, plus payoff forecasts.")}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={showArchived ? "archived" : "active"}
              onChange={(v) => setShowArchived(v === "archived")}
              options={[
                { value: "active", label: t("Active") },
                { value: "archived", label: t("Archived") },
              ]}
              ariaLabel={t("Filter liabilities")}
            />
            <Button
              variant="primary"
              size="md"
              onClick={() => setCreateOpen(true)}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              {t("Add Liability")}
            </Button>
          </div>
        }
      />

      {!showArchived && visibleLiabilities.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label={t("Outstanding ({currency})", { currency: primaryCurrency })}
            value={formatMoney(totalOutstandingMinor, primaryCurrency, "en-US", minorUnit)}
            tone={totalOutstandingMinor > 0 ? "negative" : "positive"}
            hint={
              sameCurrency.length === 1
                ? t("1 {currency} liability", { currency: primaryCurrency })
                : t("{count} {currency} liabilities", {
                    count: sameCurrency.length,
                    currency: primaryCurrency,
                  })
            }
          />
          <MetricCard
            label={t("Principal Repaid ({currency})", { currency: primaryCurrency })}
            value={formatMoney(totalPaidMinor, primaryCurrency, "en-US", minorUnit)}
            tone="positive"
            hint={t("{percent}% of original principal", { percent: overallProgress.toFixed(1) })}
          />
          <MetricCard
            label={t("Active Obligations")}
            value={String(visibleLiabilities.filter((l) => l.status !== "paid_off").length)}
            tone="default"
            hint={t("{count} paid off", {
              count: visibleLiabilities.filter((l) => l.status === "paid_off").length,
            })}
          />
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <Skeleton className="h-52" />
            <Skeleton className="h-52" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-96" />
          </div>
        </div>
      ) : error ? (
        <ErrorState
          title={t("Unable to load liabilities")}
          message={error instanceof Error ? error.message : t("Failed to load debts.")}
          onRetry={() => refetch()}
        />
      ) : visibleLiabilities.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-7 h-7" />}
          title={showArchived ? t("No archived liabilities") : t("No liabilities tracked")}
          description={
            showArchived
              ? t("Archived loans and paid-off liabilities appear here.")
              : t("Add a loan or credit obligation to track remaining principal, accrued interest, and payoff timelines.")
          }
          action={
            !showArchived ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setCreateOpen(true)}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                {t("Add First Liability")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {visibleLiabilities.map((liability) => (
              <DebtCard
                key={liability.id}
                liability={liability}
                isSelected={activeLiability?.id === liability.id}
                onSelect={setSelectedLiability}
                onRepay={setRepayTarget}
                onEdit={setEditTarget}
                onAccrueInterest={setInterestTarget}
                onArchive={setConfirmArchiveTarget}
                onRestore={(l) => restoreMutation.mutate(l.id)}
              />
            ))}
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <DebtProjectionCard liability={activeLiability} />
          </div>
        </div>
      )}

      <CreateDebtDialog open={createOpen} onOpenChange={setCreateOpen} accounts={accounts} />
      <RepaymentDialog
        liability={repayTarget}
        open={Boolean(repayTarget)}
        onOpenChange={(open) => !open && setRepayTarget(null)}
        accounts={accounts}
      />
      <EditLiabilityDialog
        liability={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => !open && setEditTarget(null)}
      />
      <AccruedInterestDialog
        liability={interestTarget}
        open={Boolean(interestTarget)}
        onOpenChange={(open) => !open && setInterestTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(confirmArchiveTarget)}
        onOpenChange={(open) => !open && setConfirmArchiveTarget(null)}
        title={t('Archive liability "{name}"?', { name: confirmArchiveTarget?.name ?? "" })}
        description={t("Archived liabilities remain in your double-entry ledger history and can be restored anytime.")}
        confirmLabel={t("Archive Liability")}
        tone="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => confirmArchiveTarget && archiveMutation.mutate(confirmArchiveTarget.id)}
      />
    </div>
  );
};
