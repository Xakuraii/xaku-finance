import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Trash2, CheckCircle2, PauseCircle } from "lucide-react";
import {
  createRecurringObligation,
  deleteRecurringObligation,
  fetchRecurringObligations,
  updateRecurringObligation,
} from "../api/analytics-api";

export const RecurringObligationsPanel: React.FC<{ currency?: string }> = ({
  currency = "USD",
}) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"bill" | "subscription" | "reserved" | "savings_plan">("bill");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<"weekly" | "monthly" | "quarterly" | "yearly" | "one_off">("monthly");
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
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
        <div>
          <h2 className="text-base font-semibold text-main flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-gold" />
            Recurring Obligations &amp; Planned Commitments
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Reserved bills, subscriptions, and planned savings deducted cleanly inside Safe-to-Spend.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] text-xs text-[var(--negative)]">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end bg-[var(--surface-raised)] p-3.5 rounded-xl border border-[var(--border)] text-xs"
      >
        <div className="lg:col-span-2">
          <label className="block text-[11px] text-muted mb-1">Commitment Name</label>
          <input
            type="text"
            placeholder="e.g. Apartment Rent"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-main focus:outline-none focus:border-gold"
          />
        </div>

        <div>
          <label className="block text-[11px] text-muted mb-1">Kind</label>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as any)}
            className="w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2 py-1.5 text-main"
          >
            <option value="bill">Bill</option>
            <option value="subscription">Subscription</option>
            <option value="reserved">Reserved</option>
            <option value="savings_plan">Savings Plan</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-muted mb-1">Amount ({currency})</label>
          <input
            type="text"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-main font-mono focus:outline-none focus:border-gold"
          />
        </div>

        <div>
          <label className="block text-[11px] text-muted mb-1">Next Due Date</label>
          <input
            type="date"
            value={nextDueDate}
            onChange={(e) => setNextDueDate(e.target.value)}
            className="w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2 py-1.5 text-main"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={cadence}
            onChange={(e) => setCadence(e.target.value as any)}
            aria-label="Cadence"
            className="rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2 py-1.5 text-main"
          >
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="quarterly">Quarterly</option>
            <option value="yearly">Yearly</option>
            <option value="one_off">Once</option>
          </select>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-gold text-black font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </form>

      {isLoading ? (
        <div className="text-xs text-muted py-6 text-center">Loading obligations...</div>
      ) : obligations.length === 0 ? (
        <div className="text-xs text-muted py-6 text-center">
          No recurring obligations tracked yet. Add upcoming rent, utilities, or automatic savings plans above.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] text-xs">
          {obligations.map((ob) => (
            <div
              key={ob.id}
              className={`py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                ob.is_active ? "" : "opacity-50"
              }`}
            >
              <div>
                <div className="font-semibold text-main flex items-center gap-2">
                  <span>{ob.name}</span>
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] text-muted">
                    {ob.kind.replace("_", " ")}
                  </span>
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  Due {ob.next_due_date} • {ob.cadence}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-main">
                  {ob.amount} {ob.currency_code}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    toggleMutation.mutate({ id: ob.id, isActive: ob.is_active })
                  }
                  title={ob.is_active ? "Pause obligation" : "Resume obligation"}
                  className="p-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-raised)] text-muted hover:text-main cursor-pointer"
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
                  className="p-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--negative-bg)] text-muted hover:text-[var(--negative)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
