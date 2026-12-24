import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, PiggyBank } from "lucide-react";
import {
  archiveSavingsGoal,
  fetchSavingsGoals,
  restoreSavingsGoal,
  SavingsGoal,
} from "../api/savings-api";
import { getAccounts } from "@/features/accounts/api";
import { SavingsGoalCard } from "../components/savings-goal-card";
import { GoalProjectionCard } from "../components/goal-projection-card";
import { CreateGoalDialog } from "../components/create-goal-dialog";
import { EditGoalDialog } from "../components/edit-goal-dialog";
import { ContributeDialog } from "../components/contribute-dialog";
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
import { formatMoney } from "@/lib/money";
import { useI18n } from "@/lib/i18n/i18n-context";

export const SavingsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { mode } = useCurrency();
  const primaryCurrency = mode === "KHR" ? "KHR" : "USD";

  const [showArchived, setShowArchived] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<SavingsGoal | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [contributingGoal, setContributingGoal] = useState<SavingsGoal | null>(null);
  const [confirmArchiveGoal, setConfirmArchiveGoal] = useState<SavingsGoal | null>(null);

  const {
    data: goals = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["savings-goals", showArchived],
    queryFn: () => fetchSavingsGoals(showArchived),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => getAccounts(false),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archiveSavingsGoal(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      setConfirmArchiveGoal(null);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => restoreSavingsGoal(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
    },
  });

  const visibleGoals = showArchived
    ? goals.filter((g) => g.is_archived)
    : goals.filter((g) => !g.is_archived);

  const activeGoal =
    visibleGoals.find((g) => g.id === selectedGoal?.id) ?? visibleGoals[0] ?? null;

  const sameCurrencyGoals = visibleGoals.filter((g) => g.currency === primaryCurrency);
  const minorUnit = primaryCurrency === "KHR" ? 0 : 2;
  const totalSavedMinor = sameCurrencyGoals.reduce((acc, g) => acc + g.current_amount_minor, 0);
  const totalTargetMinor = sameCurrencyGoals.reduce((acc, g) => acc + g.target_amount_minor, 0);
  const earmarkedCount = visibleGoals.filter((g) => g.strategy === "earmark").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Savings Goals & Reserves")}
        subtitle={t(
          "Organize dedicated savings accounts and non-transfer virtual earmarks with milestone projections."
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={showArchived ? "archived" : "active"}
              onChange={(v) => setShowArchived(v === "archived")}
              options={[
                { value: "active", label: t("Active") },
                { value: "archived", label: t("Archived") },
              ]}
              ariaLabel={t("Filter savings goals")}
            />
            <Button
              variant="primary"
              size="md"
              onClick={() => setCreateOpen(true)}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              {t("New Savings Goal")}
            </Button>
          </div>
        }
      />

      {!showArchived && visibleGoals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label={t("Saved in {currency}", { currency: primaryCurrency })}
            value={formatMoney(totalSavedMinor, primaryCurrency, "en-US", minorUnit)}
            tone="accent"
            hint={
              sameCurrencyGoals.length === 1
                ? t("1 {currency} goal", { currency: primaryCurrency })
                : t("{count} {currency} goals", {
                    count: sameCurrencyGoals.length,
                    currency: primaryCurrency,
                  })
            }
          />
          <MetricCard
            label={t("Target in {currency}", { currency: primaryCurrency })}
            value={formatMoney(totalTargetMinor, primaryCurrency, "en-US", minorUnit)}
            tone="default"
            hint={
              totalTargetMinor > 0
                ? t("{percent}% funded overall", {
                    percent: Math.min(100, (totalSavedMinor / totalTargetMinor) * 100).toFixed(1),
                  })
                : t("No target set")
            }
          />
          <MetricCard
            label={t("Allocation Breakdown")}
            value={t("{count} Goals", { count: visibleGoals.length })}
            tone="info"
            hint={t("{earmarked} reserved earmark · {dedicated} dedicated account", {
              earmarked: earmarkedCount,
              dedicated: visibleGoals.length - earmarkedCount,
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
          title={t("Unable to load savings goals")}
          message={error instanceof Error ? error.message : t("Failed to load savings goals.")}
          onRetry={() => refetch()}
        />
      ) : visibleGoals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="w-7 h-7" />}
          title={showArchived ? t("No archived savings goals") : t("No savings goals yet")}
          description={
            showArchived
              ? t("Goals you archive will appear here.")
              : t(
                  "Create your first savings goal to separate dedicated savings from everyday spending or reserve earmarks."
                )
          }
          action={
            !showArchived ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setCreateOpen(true)}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                {t("Create First Goal")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {visibleGoals.map((goal) => (
              <SavingsGoalCard
                key={goal.id}
                goal={goal}
                isSelected={activeGoal?.id === goal.id}
                onSelect={setSelectedGoal}
                onContribute={setContributingGoal}
                onEdit={setEditingGoal}
                onArchive={setConfirmArchiveGoal}
                onRestore={(g) => restoreMutation.mutate(g.id)}
              />
            ))}
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <GoalProjectionCard goal={activeGoal} />
          </div>
        </div>
      )}

      <CreateGoalDialog open={createOpen} onOpenChange={setCreateOpen} accounts={accounts} />
      <EditGoalDialog
        goal={editingGoal}
        open={Boolean(editingGoal)}
        onOpenChange={(open) => !open && setEditingGoal(null)}
      />
      <ContributeDialog
        goal={contributingGoal}
        open={Boolean(contributingGoal)}
        onOpenChange={(open) => !open && setContributingGoal(null)}
        accounts={accounts}
      />
      <ConfirmDialog
        open={Boolean(confirmArchiveGoal)}
        onOpenChange={(open) => !open && setConfirmArchiveGoal(null)}
        title={t('Archive savings goal "{name}"?', { name: confirmArchiveGoal?.name ?? "" })}
        description={t("Archived goals remain in your ledger history and can be restored anytime.")}
        confirmLabel={t("Archive Goal")}
        tone="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => confirmArchiveGoal && archiveMutation.mutate(confirmArchiveGoal.id)}
      />
    </div>
  );
};
