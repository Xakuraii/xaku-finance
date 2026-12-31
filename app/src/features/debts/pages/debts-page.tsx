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
import { formatKhr, formatUsd, useCurrency } from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

type DirectionFilter = "all" | "borrow" | "lend";

function toUsdMajor(minor: number, currency: string, usdToKhrRate: number): number {
  const major = minor / 100;
  if (currency.toUpperCase() === "KHR") {
    return usdToKhrRate > 0 ? major / usdToKhrRate : 0;
  }
  return major;
}

export const DebtsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { mode, dualPrimary, usdToKhrRate } = useCurrency();

  const [showArchived, setShowArchived] = useState(false);
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("all");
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

  const baseLiabilities = showArchived
    ? liabilities.filter((l) => l.is_archived)
    : liabilities.filter((l) => !l.is_archived);

  const visibleLiabilities =
    directionFilter === "all"
      ? baseLiabilities
      : baseLiabilities.filter((l) => (l.direction || "borrow") === directionFilter);

  const activeLiability =
    visibleLiabilities.find((l) => l.id === selectedLiability?.id) ??
    visibleLiabilities[0] ??
    null;

  const borrowItems = baseLiabilities.filter((l) => (l.direction || "borrow") === "borrow");
  const lendItems = baseLiabilities.filter((l) => l.direction === "lend");

  const borrowTotalUsd = borrowItems.reduce(
    (sum, l) => sum + toUsdMajor(l.outstanding_principal_minor, l.currency, usdToKhrRate),
    0
  );
  const lendTotalUsd = lendItems.reduce(
    (sum, l) => sum + toUsdMajor(l.outstanding_principal_minor, l.currency, usdToKhrRate),
    0
  );
  const netUsd = lendTotalUsd - borrowTotalUsd;

  const formatDualUsdBase = (usdVal: number, signed = false) => {
    const khrVal = usdVal * usdToKhrRate;
    const prefix = signed && usdVal > 0 ? "+" : "";
    const usdStr = `${prefix}${formatUsd(usdVal)}`;
    const khrStr = `${prefix}${formatKhr(khrVal)}`;
    if (mode === "KHR") return { primary: khrStr, secondary: usdStr };
    if (mode === "USD") return { primary: usdStr, secondary: khrStr };
    return dualPrimary === "KHR"
      ? { primary: khrStr, secondary: usdStr }
      : { primary: usdStr, secondary: khrStr };
  };

  const borrowDual = formatDualUsdBase(borrowTotalUsd);
  const lendDual = formatDualUsdBase(lendTotalUsd);
  const netDual = formatDualUsdBase(netUsd, true);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Borrow & Lend")}
        subtitle={t("Track money you borrowed from others and money friends borrowed from you — 0% friendly loans included.")}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={directionFilter}
              onChange={(v) => setDirectionFilter(v as DirectionFilter)}
              options={[
                { value: "all", label: t("All") },
                { value: "borrow", label: t("I Borrowed") },
                { value: "lend", label: t("I Lent") },
              ]}
              ariaLabel={t("Filter borrow or lend")}
            />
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
              {t("Add Record")}
            </Button>
          </div>
        }
      />

      {!showArchived && baseLiabilities.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label={t("I Owe (Borrowed)")}
            value={borrowDual.primary}
            secondaryValue={borrowDual.secondary}
            tone={borrowTotalUsd > 0 ? "negative" : "positive"}
            hint={t("{count} borrowed record(s)", { count: borrowItems.length })}
          />
          <MetricCard
            label={t("Owed to Me (Lent)")}
            value={lendDual.primary}
            secondaryValue={lendDual.secondary}
            tone={lendTotalUsd > 0 ? "positive" : "default"}
            hint={t("{count} lent record(s)", { count: lendItems.length })}
          />
          <MetricCard
            label={t("Net Position")}
            value={netDual.primary}
            secondaryValue={netDual.secondary}
            tone={netUsd > 0 ? "positive" : netUsd < 0 ? "negative" : "default"}
            hint={
              netUsd > 0
                ? t("Others owe you more overall")
                : netUsd < 0
                ? t("You owe more overall")
                : t("All even")
            }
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

      <CreateDebtDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        accounts={accounts}
        defaultDirection={directionFilter === "lend" ? "lend" : "borrow"}
      />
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
        title={t('Delete / remove "{name}"?', { name: confirmArchiveTarget?.name ?? "" })}
        description={t("Strict warning: removing this Borrow & Lend record hides it from your net position and active balances. You can restore it from Archived anytime.")}
        confirmLabel={t("Delete Record")}
        tone="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => confirmArchiveTarget && archiveMutation.mutate(confirmArchiveTarget.id)}
      />
    </div>
  );
};
