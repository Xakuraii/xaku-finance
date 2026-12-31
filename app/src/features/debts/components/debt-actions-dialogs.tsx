import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Percent, Pencil } from "lucide-react";
import {
  fetchDebtInterest,
  Liability,
  recordAccruedInterest,
  updateLiability,
} from "../api/debts-api";
import {
  Button,
  DialogShell,
  Field,
  SelectInput,
  Skeleton,
  TextInput,
  TextareaInput,
} from "@/components/ui";
import { localDateString } from "@/lib/format";
import { useI18n } from "@/lib/i18n/i18n-context";

const INTEREST_TYPE_LABELS: Record<string, string> = {
  simple: "simple",
  compound: "compound",
  fixed: "fixed",
  variable: "variable",
  none: "none",
};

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
  const { t } = useI18n();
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
      if (!liability) throw new Error(t("No liability selected"));
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error(t("Liability name is required"));
      const parsedDueDay = dueDay.trim() ? Number.parseInt(dueDay.trim(), 10) : null;
      if (
        parsedDueDay !== null &&
        (Number.isNaN(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31)
      ) {
        throw new Error(t("Due day must be between 1 and 31"));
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
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["net-worth"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : t("Failed to update liability"));
    },
  });

  if (!liability) return null;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Edit Liability")}
      description={liability.name}
      icon={<Pencil className="w-4 h-4" />}
      size="md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          mutation.mutate();
        }}
        className="space-y-4"
      >
        {error && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs">
            {error}
          </div>
        )}

        <Field label={t("Liability Name")} required>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Lender")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                placeholder={t("e.g., ABA Bank")}
              />
            )}
          </Field>
          <Field label={t("Status")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "paid_off")}
              >
                <option value="active">{t("Active")}</option>
                <option value="paid_off">{t("Paid Off")}</option>
              </SelectInput>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("APR (%)")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="text"
                inputMode="decimal"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder={t("e.g., 6.50")}
                className="font-mono"
              />
            )}
          </Field>
          <Field label={t("Interest Type")}>
            {({ id, describedBy }) => (
              <SelectInput
                id={id}
                aria-describedby={describedBy}
                value={interestType}
                onChange={(e) => setInterestType(e.target.value)}
              >
                <option value="fixed">{t("Fixed")}</option>
                <option value="variable">{t("Variable")}</option>
                <option value="simple">{t("Simple")}</option>
                <option value="compound">{t("Compound")}</option>
              </SelectInput>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Due Day (1–31)")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="15"
              />
            )}
          </Field>
          <Field label={t("Next Due Date")}>
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            )}
          </Field>
        </div>

        <Field label={t("Notes")}>
          {({ id, describedBy }) => (
            <TextareaInput
              id={id}
              aria-describedby={describedBy}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Optional terms or account notes...")}
            />
          )}
        </Field>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? t("Saving...") : t("Save Changes")}
          </Button>
        </div>
      </form>
    </DialogShell>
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
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const todayStr = localDateString();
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
      if (!liability) throw new Error(t("No liability selected"));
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
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["net-worth"] });
      setAmount("");
      setNote("");
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : t("Failed to accrue interest"));
    },
  });

  if (!liability) return null;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Accrued Interest — {name}", { name: liability.name })}
      description={
        liability.interest_rate
          ? t("APR: {rate}% · {currency}", {
              rate: liability.interest_rate,
              currency: liability.currency,
            })
          : t("APR: Manual · {currency}", { currency: liability.currency })
      }
      icon={<Percent className="w-4 h-4" />}
      size="lg"
    >
      <div className="space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            accrueMutation.mutate();
          }}
          className="space-y-3 p-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)]"
        >
          <div className="text-xs font-semibold text-[var(--text)]">{t("Post Interest Accrual")}</div>
          {error && (
            <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--negative-bg)] border border-[var(--negative-border)] text-[var(--negative)] text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Period Start")} required>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                />
              )}
            </Field>
            <Field label={t("Period End")} required>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                />
              )}
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Amount ({currency}) — optional", { currency: liability.currency })}>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("Blank computes from APR")}
                  className="font-mono"
                />
              )}
            </Field>
            <Field label={t("Note")}>
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("Monthly statement interest")}
                />
              )}
            </Field>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={accrueMutation.isPending}>
              {accrueMutation.isPending ? t("Posting...") : t("Post Accrued Interest")}
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            {t("Accrual History ({count})", { count: history.length })}
          </div>
          {historyLoading ? (
            <Skeleton className="h-20" />
          ) : history.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-[var(--radius-md)]">
              {t("No interest accruals recorded yet for this liability.")}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {history.map((item) => {
                const interestTypeLabel = INTEREST_TYPE_LABELS[item.interest_type]
                  ? t(INTEREST_TYPE_LABELS[item.interest_type])
                  : item.interest_type;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--text)] flex items-center gap-1.5 font-tabular">
                        <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>
                          {item.period_start} → {item.period_end}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {item.rate_used
                          ? t("{rate}% {type}", {
                              rate: item.rate_used,
                              type: interestTypeLabel,
                            })
                          : interestTypeLabel}
                        {item.note ? ` · ${item.note}` : ""}
                      </div>
                    </div>
                    <div className="font-tabular font-semibold text-[var(--text)]">
                      {item.amount} {liability.currency}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DialogShell>
  );
};
