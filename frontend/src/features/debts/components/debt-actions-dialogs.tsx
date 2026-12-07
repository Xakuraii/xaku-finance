import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Percent, Pencil, X } from "lucide-react";
import {
  fetchDebtInterest,
  Liability,
  recordAccruedInterest,
  updateLiability,
} from "../api/debts-api";

interface EditLiabilityDialogProps {
  liability: Liability | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const EditLiabilityDialog: React.FC<EditLiabilityDialogProps> = ({
  liability,
  open,
  onOpenChange,
}) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [lender, setLender] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [interestType, setInterestType] = useState("fixed");
  const [dueDay, setDueDay] = useState("");
  const [nextDueDate, setNextDueDate] = useState("");
  const [status, setStatus] = useState<"active" | "paid_off">("active");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !liability) return;
    setName(liability.name);
    setLender(liability.lender ?? "");
    setInterestRate(liability.interest_rate ?? "");
    setInterestType(liability.interest_type || "fixed");
    setDueDay(liability.due_day ? String(liability.due_day) : "");
    setNextDueDate(liability.next_due_date ?? "");
    setStatus(liability.status === "paid_off" ? "paid_off" : "active");
    setNotes(liability.notes ?? "");
    setError(null);
  }, [open, liability]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!liability) throw new Error("No liability selected");
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("Liability name is required");
      const parsedDueDay = dueDay.trim() ? Number.parseInt(dueDay.trim(), 10) : null;
      if (parsedDueDay !== null && (Number.isNaN(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31)) {
        throw new Error("Due day must be between 1 and 31");
      }
      return updateLiability(liability.id, {
        name: trimmedName,
        lender: lender.trim() ? lender.trim() : null,
        interest_rate: interestRate.trim() ? interestRate.trim() : null,
        interest_type: interestType,
        due_day: parsedDueDay,
        next_due_date: nextDueDate.trim() ? nextDueDate.trim() : null,
        status,
        notes: notes.trim() ? notes.trim() : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["net-worth"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Failed to update liability");
    },
  });

  if (!open || !liability) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-slide-up">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-semibold text-base text-[var(--text)]">Edit Liability</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-muted hover:text-main p-1 rounded-lg hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            mutation.mutate();
          }}
          className="p-5 space-y-4 text-sm"
        >
          {error && (
            <div className="p-3 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Liability Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Lender</label>
              <input
                type="text"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                placeholder="e.g., ABA Bank"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "paid_off")}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="active">Active</option>
                <option value="paid_off">Paid Off</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">APR (%)</label>
              <input
                type="text"
                inputMode="decimal"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder="e.g., 6.50"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] font-mono focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Interest Type</label>
              <select
                value={interestType}
                onChange={(e) => setInterestType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="fixed">Fixed</option>
                <option value="variable">Variable</option>
                <option value="simple">Simple</option>
                <option value="compound">Compound</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Due Day (1-31)</label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="15"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Next Due Date</label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional terms or account notes..."
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)] resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-lg border border-[var(--border)] text-muted hover:text-main cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-4 py-2 rounded-lg bg-gold font-semibold hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {mutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AccruedInterestDialogProps {
  liability: Liability | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AccruedInterestDialog: React.FC<AccruedInterestDialogProps> = ({
  liability,
  open,
  onOpenChange,
}) => {
  const queryClient = useQueryClient();
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;
  const [periodStart, setPeriodStart] = useState(monthStartStr);
  const [periodEnd, setPeriodEnd] = useState(todayStr);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPeriodStart(monthStartStr);
    setPeriodEnd(todayStr);
    setAmount("");
    setNote("");
    setError(null);
  }, [open, liability?.id, monthStartStr, todayStr]);

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: ["debt-interest", liability?.id],
    queryFn: () => fetchDebtInterest(liability!.id),
    enabled: open && Boolean(liability?.id),
  });

  const accrueMutation = useMutation({
    mutationFn: () => {
      if (!liability) throw new Error("No liability selected");
      return recordAccruedInterest(liability.id, {
        amount: amount.trim() ? amount.trim() : null,
        period_start: periodStart,
        period_end: periodEnd,
        note: note.trim() ? note.trim() : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debt-interest", liability?.id] });
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["net-worth"] });
      setAmount("");
      setNote("");
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Failed to accrue interest");
    },
  });

  if (!open || !liability) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-slide-up">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div>
            <h2 className="font-semibold text-base text-[var(--text)] flex items-center gap-2">
              <Percent className="w-4 h-4 text-[var(--accent)]" />
              Accrued Interest — {liability.name}
            </h2>
            <p className="text-[11px] text-muted mt-0.5">
              APR: {liability.interest_rate ? `${liability.interest_rate}%` : "Manual"} ·{" "}
              {liability.currency}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-muted hover:text-main p-1 rounded-lg hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-sm max-h-[80vh] overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              accrueMutation.mutate();
            }}
            className="space-y-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
          >
            <div className="text-xs font-semibold text-main">Post Interest Accrual</div>
            {error && (
              <div className="p-2.5 rounded-lg bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Period Start
                </label>
                <input
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Period End
                </label>
                <input
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Amount ({liability.currency}) — optional
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Leave blank to compute from APR"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-mono text-[var(--text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Monthly statement interest"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={accrueMutation.isPending}
                className="px-3.5 py-1.5 rounded-lg bg-gold text-xs font-semibold hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {accrueMutation.isPending ? "Posting..." : "Post Accrued Interest"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-muted uppercase tracking-wider">
              Accrual History ({history.length})
            </div>
            {historyLoading ? (
              <div className="py-6 text-center text-xs text-muted">Loading interest history...</div>
            ) : history.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted border border-dashed border-[var(--border)] rounded-xl">
                No interest accruals recorded yet for this liability.
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-xs"
                  >
                    <div>
                      <div className="font-medium text-main flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-muted" />
                        <span>
                          {item.period_start} → {item.period_end}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">
                        {item.rate_used ? `${item.rate_used}% ${item.interest_type}` : item.interest_type}
                        {item.note ? ` · ${item.note}` : ""}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-main">
                      {item.amount} {liability.currency}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
