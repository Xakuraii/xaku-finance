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
import {
  convertMajorToUsdAndKhr,
  formatKhr,
  formatUsd,
  useCurrency,
} from "@/lib/currency-context";
import { useI18n } from "@/lib/i18n/i18n-context";

export const SavingsPage: React.FC = () => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { mode, dualPrimary, usdToKhrRate } = useCurrency();
  const useKhrPrimary = mode === "KHR" || (mode === "BOTH" && dualPrimary === "KHR");

  const [showArchived, setShowArchived] = useState(false);
  const [methodFilter, setMethodFilter] = useState<"all" | "piggy_bank" | "earmark" | "bank_savings">("all");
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

  const getGoalMethod = (g: SavingsGoal): "piggy_bank" | "earmark" | "bank_savings" => {
    if (g.saving_method === "piggy_bank" || g.saving_method === "bank_savings" || g.saving_method === "earmark") {
      return g.saving_method;
    }
    const n = (g.notes || "").toLowerCase();
    if (n.includes("[piggy bank]") || n.includes("piggy bank")) return "piggy_bank";
    if (n.includes("[bank savings]") || g.strategy === "linked_account") return "bank_savings";
    return "earmark";
  };

  const visibleGoals = (showArchived
    ? goals.filter((g) => g.is_archived)
    : goals.filter((g) => !g.is_archived)
  ).filter((g) => (methodFilter === "all" ? true : getGoalMethod(g) === methodFilter));

  const activeGoal =
    visibleGoals.find((g) => g.id === selectedGoal?.id) ?? visibleGoals[0] ?? null;

  const totalSavedUsd = visibleGoals.reduce((sum, g) => {
    const mu = g.currency.toUpperCase() === "KHR" ? 2 : 2;
    return sum + convertMajorToUsdAndKhr(g.current_amount_minor / 10 ** mu, g.currency, usdToKhrRate).usd;
  }, 0);
  const totalTargetUsd = visibleGoals.reduce((sum, g) => {
    const mu = g.currency.toUpperCase() === "KHR" ? 2 : 2;
    return sum + convertMajorToUsdAndKhr(g.target_amount_minor / 10 ** mu, g.currency, usdToKhrRate).usd;
  }, 0);
  const leftToSaveUsd = Math.max(0, totalTargetUsd - totalSavedUsd);
  const earmarkedCount = visibleGoals.filter((g) => g.strategy === "earmark").length;

  const formatDualGoal = (usdVal: number) => ({
    primary: useKhrPrimary ? formatKhr(usdVal * usdToKhrRate) : formatUsd(usdVal),
    secondary: useKhrPrimary ? formatUsd(usdVal) : formatKhr(usdVal * usdToKhrRate),
  });
  const savedDual = formatDualGoal(totalSavedUsd);
  const targetDual = formatDualGoal(totalTargetUsd);
  const leftDual = formatDualGoal(leftToSaveUsd);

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

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Filter savings by method")}>
        {[
          { id: "all", label: t("All Methods") },
          { id: "piggy_bank", label: t("Piggy Bank") },
          { id: "earmark", label: t("Goal Promise") },
          { id: "bank_savings", label: t("Bank Savings") },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={methodFilter === opt.id}
            onClick={() => setMethodFilter(opt.id as typeof methodFilter)}
            className={
              methodFilter === opt.id
                ? "px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent)] text-[var(--on-accent)] cursor-pointer transition-colors"
                : "px-3 py-1 rounded-full text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
            }
          >
            {opt.label}
          </button>
        ))}
      </div>

      {!showArchived && visibleGoals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <MetricCard
            label={t("Total Saved")}
            value={savedDual.primary}
            secondaryValue={savedDual.secondary}
            tone="positive"
            hint={t("{count} active goals", { count: visibleGoals.length })}
          />
          <MetricCard
            label={t("Goal Target")}
            value={targetDual.primary}
            secondaryValue={targetDual.secondary}
            tone="accent"
            hint={
              totalTargetUsd > 0
                ? t("{percent}% funded overall", {
                    percent: Math.min(100, (totalSavedUsd / totalTargetUsd) * 100).toFixed(1),
                  })
                : t("No target set")
            }
          />
          <MetricCard
            label={t("Left to Save")}
            value={leftDual.primary}
            secondaryValue={leftDual.secondary}
            tone={leftToSaveUsd <= 0 ? "positive" : "default"}
            hint={leftToSaveUsd <= 0 ? t("All targets reached!") : t("Remaining toward goals")}
          />
          <MetricCard
            label={t("Goal Breakdown")}
            value={t("{count} Goals", { count: visibleGoals.length })}
            secondaryValue={t("{earmarked} earmark · {dedicated} account", {
              earmarked: earmarkedCount,
              dedicated: visibleGoals.length - earmarkedCount,
            })}
            tone="info"
            hint={t("Keep savings separate from spendable cash")}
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
        title={t('Delete / remove savings goal "{name}"?', { name: confirmArchiveGoal?.name ?? "" })}
        description={t("Strict warning: deleting this goal removes it from active targets and total savings progress. You can still restore it from Archived if needed.")}
        confirmLabel={t("Delete Goal")}
        tone="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => confirmArchiveGoal && archiveMutation.mutate(confirmArchiveGoal.id)}
      />
    </div>
  );
};
