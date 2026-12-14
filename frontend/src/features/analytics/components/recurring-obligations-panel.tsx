import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Trash2, CheckCircle2, PauseCircle } from "lucide-react";
import {
  createRecurringObligation,
  deleteRecurringObligation,
  fetchRecurringObligations,
  updateRecurringObligation,
} from "../api/analytics-api";
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, ErrorState, SelectInput, StatusBadge, TextInput } from "@/components/ui";
import { cn } from "@/lib/utils";

type ObligationKind = "bill" | "subscription" | "reserved" | "savings_plan";
type ObligationCadence = "weekly" | "monthly" | "quarterly" | "yearly" | "one_off";

export const RecurringObligationsPanel: React.FC<{ currency?: string }> = ({
  currency = "USD",
}) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ObligationKind>("bill");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<ObligationCadence>("monthly");
  const [nextDueDate, setNextDueDate] = useState(() => new Date().toISOString().slice(0, 10));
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
      setErrorMsg(err instanceof Error ? err.message : "Failed to save obligation.");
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
      setErrorMsg("Name, amount, and next due date are required.");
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
            <CardTitle className="text-base">Recurring Obligations &amp; Planned Commitments</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Reserved bills, subscriptions, and planned savings deducted inside Safe-to-Spend.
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
              Commitment Name
            </label>
            <TextInput
              id="ob-name"
              compact
              type="text"
              placeholder="e.g. Apartment Rent"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="ob-kind" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Kind
            </label>
            <SelectInput
              id="ob-kind"
              compact
              value={kind}
              onChange={(e) => setKind(e.target.value as ObligationKind)}
            >
              <option value="bill">Bill</option>
              <option value="subscription">Subscription</option>
              <option value="reserved">Reserved</option>
              <option value="savings_plan">Savings Plan</option>
            </SelectInput>
          </div>

          <div>
            <label htmlFor="ob-amount" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Amount ({currency})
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
              Next Due Date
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
              aria-label="Cadence"
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
              <option value="one_off">Once</option>
            </SelectInput>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createMutation.isPending}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add
            </Button>
          </div>
        </form>

        {isLoading ? (
          <div className="text-xs text-[var(--text-muted)] py-6 text-center">
            Loading obligations...
          </div>
        ) : obligations.length === 0 ? (
          <EmptyState
            title="No recurring obligations tracked yet"
            description="Add upcoming rent, utilities, or planned savings commitments above."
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
                      {ob.kind.replace("_", " ")}
                    </StatusBadge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono">
                    Due {ob.next_due_date} · {ob.cadence}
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
                    title={ob.is_active ? "Pause obligation" : "Resume obligation"}
                    aria-label={ob.is_active ? "Pause obligation" : "Resume obligation"}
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
                    title="Delete obligation"
                    aria-label="Delete obligation"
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
