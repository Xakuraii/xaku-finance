import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Trash2, CheckCircle2, PauseCircle } from "lucide-react";
import {
  createRecurringObligation,
  deleteRecurringObligation,
  fetchRecurringObligations,
  updateRecurringObligation,
} from "../api/analytics-api";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, ErrorState, SelectInput, StatusBadge, TextInput } from "@/components/ui";
import { cn } from "@/lib/utils";

type ObligationKind = "bill" | "subscription" | "reserved" | "savings_plan";
type ObligationCadence = "weekly" | "monthly" | "quarterly" | "yearly" | "one_off";

const OBLIGATION_KIND_LABELS: Record<ObligationKind, string> = {
  bill: "bill",
  subscription: "subscription",
  reserved: "reserved",
  savings_plan: "savings plan",
};

const OBLIGATION_CADENCE_LABELS: Record<ObligationCadence, string> = {
  weekly: "weekly",
  monthly: "monthly",
  quarterly: "quarterly",
  yearly: "yearly",
  one_off: "one_off",
};

export const RecurringObligationsPanel: React.FC<{ currency?: string }> = ({
  currency = "USD",
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ObligationKind>("bill");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<ObligationCadence>("monthly");
  const [nextDueDate, setNextDueDate] = useState(() => localDateString());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: obligations = [], isLoading } = useQuery({
    queryKey: ["analytics", "recurring-obligations"],
    queryFn: () => fetchRecurringObligations(true),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["analytics", "recurring-obligations"] });
    queryClient.invalidateQueries({ queryKey: ["analytics", "safe-to-spend"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createRecurringObligation({
        name: name.trim(),
        kind,
        amount: amount.trim(),
        currency_code: currency,
        cadence,
        next_due_date: nextDueDate,
        is_reserved: kind !== "savings_plan",
      }),
    onSuccess: () => {
      setName("");
      setAmount("");
      setErrorMsg(null);
      invalidateAll();
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : t("Failed to save obligation."));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateRecurringObligation(id, { is_active: !isActive }),
    onSuccess: invalidateAll,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRecurringObligation(id),
    onSuccess: invalidateAll,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !amount.trim() || !nextDueDate) {
      setErrorMsg(t("Name, amount, and next due date are required."));
      return;
    }
    createMutation.mutate();
  };

  return (
    <Card padding="lg">
      <CardHeader>
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
          >
            <CalendarClock className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base">{t("Recurring Obligations & Planned Commitments")}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t("Reserved bills, subscriptions, and planned savings deducted inside Safe-to-Spend.")}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {errorMsg && <ErrorState message={errorMsg} />}

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end bg-[var(--surface-raised)] p-3.5 rounded-[var(--radius-lg)] border border-[var(--border)] text-xs"
        >
          <div className="lg:col-span-2">
            <label htmlFor="ob-name" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Commitment Name")}
            </label>
            <TextInput
              id="ob-name"
              compact
              type="text"
              placeholder={t("e.g. Apartment Rent")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="ob-kind" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Kind")}
            </label>
            <SelectInput
              id="ob-kind"
              compact
              value={kind}
              onChange={(e) => setKind(e.target.value as ObligationKind)}
            >
              <option value="bill">{t("Bill")}</option>
              <option value="subscription">{t("Subscription")}</option>
              <option value="reserved">{t("Reserved")}</option>
              <option value="savings_plan">{t("Savings Plan")}</option>
            </SelectInput>
          </div>

          <div>
            <label htmlFor="ob-amount" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Amount ({currency})", { currency })}
            </label>
            <TextInput
              id="ob-amount"
              compact
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-tabular"
            />
          </div>

          <div>
            <label htmlFor="ob-date" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              {t("Next Due Date")}
            </label>
            <TextInput
              id="ob-date"
              compact
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
            />
          </div>

          <div className="flex gap-2">
            <SelectInput
              compact
              value={cadence}
              onChange={(e) => setCadence(e.target.value as ObligationCadence)}
              aria-label={t("Cadence")}
            >
              <option value="monthly">{t("Monthly")}</option>
              <option value="weekly">{t("Weekly")}</option>
              <option value="quarterly">{t("Quarterly")}</option>
              <option value="yearly">{t("Yearly")}</option>
              <option value="one_off">{t("Once")}</option>
            </SelectInput>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createMutation.isPending}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              {t("Add")}
            </Button>
          </div>
        </form>

        {isLoading ? (
          <div className="text-xs text-[var(--text-muted)] py-6 text-center">
            {t("Loading obligations...")}
          </div>
        ) : obligations.length === 0 ? (
          <EmptyState
            title={t("No recurring obligations tracked yet")}
            description={t("Add upcoming rent, utilities, or planned savings commitments above.")}
            dashed
          />
        ) : (
          <div className="divide-y divide-[var(--border)] text-xs">
            {obligations.map((ob) => (
              <div
                key={ob.id}
                className={cn(
                  "py-2.5 flex flex-wrap items-center justify-between gap-3",
                  !ob.is_active && "opacity-55"
                )}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text)] flex items-center gap-2">
                    <span className="truncate">{ob.name}</span>
                    <StatusBadge tone="neutral" className="uppercase text-[10px]">
                      {t(OBLIGATION_KIND_LABELS[ob.kind] ?? ob.kind.replace("_", " "))}
                    </StatusBadge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono">
                    {t("Due {date}", { date: ob.next_due_date })} · {t(OBLIGATION_CADENCE_LABELS[ob.cadence] ?? ob.cadence)}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="font-tabular font-semibold text-sm text-[var(--text)]">
                    {ob.amount}{" "}
                    <span className="text-xs font-mono font-normal text-[var(--text-muted)]">
                      {ob.currency_code}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      toggleMutation.mutate({ id: ob.id, isActive: ob.is_active })
                    }
                    title={ob.is_active ? t("Pause obligation") : t("Resume obligation")}
                    aria-label={ob.is_active ? t("Pause obligation") : t("Resume obligation")}
                    className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
                  >
                    {ob.is_active ? (
                      <PauseCircle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--positive)]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(ob.id)}
                    title={t("Delete obligation")}
                    aria-label={t("Delete obligation")}
                    className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--negative-bg)] text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
