import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  History,
  ArrowRight,
  Pencil,
  Archive,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
import {
  archiveTransaction,
  getTransactionAudit,
  restoreTransaction,
  updateTransaction,
} from "../api";
import { Transaction } from "../types";
import { formatDateTime } from "@/lib/format";
import { MoneyDisplay } from "@/components/money";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import { parseMoneyInput } from "@/lib/money";
import { fetchCategories } from "@/features/categories/api";
import {
  Button,
  DrawerShell,
  ErrorState,
  Field,
  SelectInput,
  Skeleton,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface TransactionAuditDrawerProps {
  transaction: Transaction | null;
  isOpen: boolean;
  onClose: () => void;
  onTransactionUpdated?: (tx: Transaction) => void;
}

const TransactionInspectorBody: React.FC<{
  transaction: Transaction;
  onTransactionUpdated?: (tx: Transaction) => void;
}> = ({ transaction, onTransactionUpdated }) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [editTitle, setEditTitle] = useState(transaction.title);
  const [editAmount, setEditAmount] = useState(transaction.amount);
  const [editOccurredOn, setEditOccurredOn] = useState(transaction.occurred_on);
  const [editCategoryId, setEditCategoryId] = useState(transaction.category_id || "");
  const [editMerchant, setEditMerchant] = useState(transaction.merchant || "");
  const [editNotes, setEditNotes] = useState(transaction.notes || "");
  const [editReason, setEditReason] = useState("");
  const [archiveReason, setArchiveReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { data: auditLogs = [], isLoading } = useQuery({
    queryKey: ["transactions", "audit", transaction.id],
    queryFn: () => getTransactionAudit(transaction.id),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(false),
    enabled: isEditing,
  });

  const invalidateAll = (txId: string) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
    queryClient.invalidateQueries({ queryKey: ["transactions", "audit", txId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    queryClient.invalidateQueries({ queryKey: ["budgets"] });
    queryClient.invalidateQueries({ queryKey: ["analytics"] });
    queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateTransaction>[1]) =>
      updateTransaction(transaction.id, payload),
    onSuccess: (updated) => {
      invalidateAll(updated.id);
      setIsEditing(false);
      setActionError(null);
      setActionSuccess(t("Transaction updated with new immutable revision."));
      onTransactionUpdated?.(updated);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof IpcError ? err.message : t("Failed to update transaction."));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (reason: string) => archiveTransaction(transaction.id, reason),
    onSuccess: (archived) => {
      invalidateAll(archived.id);
      setIsArchiving(false);
      setActionError(null);
      setActionSuccess(t("Transaction archived and offsetting ledger entries posted."));
      onTransactionUpdated?.(archived);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof IpcError ? err.message : t("Failed to archive transaction."));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => restoreTransaction(transaction.id),
    onSuccess: (restored) => {
      invalidateAll(restored.id);
      setActionError(null);
      setActionSuccess(t("Transaction restored to active ledger."));
      onTransactionUpdated?.(restored);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof IpcError ? err.message : t("Failed to restore transaction."));
    },
  });

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (!editReason.trim()) {
      setActionError(t("Please enter an audit reason for modifying this ledger entry."));
      return;
    }

    const parsed = parseMoneyInput(editAmount, transaction.minor_unit ?? 2);
    if (!parsed.ok) {
      setActionError(
        t("Please enter a valid monetary amount (up to {max} decimal places).", {
          max: transaction.minor_unit ?? 2,
        })
      );
      return;
    }

    updateMutation.mutate({
      expected_version: transaction.version,
      reason: editReason.trim(),
      title: editTitle.trim(),
      amount: parsed.serialized,
      occurred_on: editOccurredOn,
      category_id: transaction.is_split ? undefined : editCategoryId || null,
      merchant: editMerchant.trim() || undefined,
      notes: editNotes.trim() || undefined,
    });
  };

  return (
    <div className="space-y-5">
      {actionError && <ErrorState message={actionError} />}

      {actionSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[var(--radius-lg)] bg-[var(--positive-bg)] border border-[var(--positive-border)] p-3 text-xs text-[var(--positive)]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Summary Header */}
      <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] border border-[var(--border)] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text)] text-sm truncate">
            {transaction.title}
          </span>
          <MoneyDisplay
            amountMinor={transaction.amount_minor}
            currency={transaction.currency}
            minorUnit={transaction.minor_unit}
            className="font-bold text-sm shrink-0"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>{t("Account: {name}", { name: transaction.account_name })}</span>
          <span className="font-mono">
            {transaction.occurred_on} · v{transaction.version}
          </span>
        </div>

        {transaction.tags && transaction.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {transaction.tags.map((tag) => (
              <StatusBadge key={tag} tone="accent">
                #{tag}
              </StatusBadge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border)]">
          {!transaction.is_archived && (
            <Button
              variant="secondary"
              size="xs"
              leftIcon={<Pencil className="w-3 h-3 text-[var(--accent-text)]" />}
              onClick={() => {
                setIsEditing((v) => !v);
                setIsArchiving(false);
                setActionError(null);
              }}
            >
              {isEditing ? t("Cancel Edit") : t("Edit Entry")}
            </Button>
          )}

          {transaction.is_archived ? (
            <Button
              variant="secondary"
              size="xs"
              leftIcon={<RotateCcw className="w-3 h-3 text-[var(--positive)]" />}
              loading={restoreMutation.isPending}
              onClick={() => restoreMutation.mutate()}
            >
              {restoreMutation.isPending ? t("Restoring...") : t("Restore Entry")}
            </Button>
          ) : (
            <Button
              variant="danger"
              size="xs"
              leftIcon={<Archive className="w-3 h-3" />}
              onClick={() => {
                setIsArchiving((v) => !v);
                setIsEditing(false);
                setActionError(null);
              }}
            >
              {t("Archive Entry")}
            </Button>
          )}
        </div>
      </div>

      {/* Inline Edit Panel */}
      {isEditing && (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3"
        >
          <div className="text-xs font-semibold text-[var(--text)]">
            {t("Correct Ledger Entry (v{from} → v{to})", {
              from: transaction.version,
              to: transaction.version + 1,
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={t("Title")} required className="sm:col-span-2">
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              )}
            </Field>
            <Field label={t("Amount ({currency})", { currency: transaction.currency })} required>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  required
                  inputMode="decimal"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="font-tabular"
                />
              )}
            </Field>
            <Field label={t("Date")} required>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  type="date"
                  required
                  value={editOccurredOn}
                  onChange={(e) => setEditOccurredOn(e.target.value)}
                  className="font-mono"
                />
              )}
            </Field>
            {!transaction.is_split && categories.length > 0 && (
              <Field label={t("Category")} className="sm:col-span-2">
                {({ id }) => (
                  <SelectInput
                    id={id}
                    compact
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                  >
                    <option value="">{t("Uncategorized")}</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            )}
            <Field label={t("Merchant")}>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  value={editMerchant}
                  onChange={(e) => setEditMerchant(e.target.value)}
                />
              )}
            </Field>
            <Field label={t("Notes")}>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              )}
            </Field>
            <Field label={t("Audit Reason")} required className="sm:col-span-2">
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder={t("e.g. Corrected receipt total or merchant typo")}
                />
              )}
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="xs" onClick={() => setIsEditing(false)}>
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="xs"
              loading={updateMutation.isPending}
            >
              {updateMutation.isPending ? t("Posting...") : t("Save Revision")}
            </Button>
          </div>
        </form>
      )}

      {/* Inline Archive Confirmation */}
      {isArchiving && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--negative-border)] bg-[var(--negative-bg)] p-4 space-y-3">
          <div className="text-xs font-semibold text-[var(--negative)]">
            {t("Soft-Archive Transaction")}
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {t("Archiving preserves full audit history while posting reversing ledger entries.")}
          </p>
          <TextInput
            compact
            value={archiveReason}
            onChange={(e) => setArchiveReason(e.target.value)}
            placeholder={t("Reason for archiving (e.g. Duplicate entry)")}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="xs" onClick={() => setIsArchiving(false)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="danger"
              size="xs"
              loading={archiveMutation.isPending}
              onClick={() => archiveMutation.mutate(archiveReason.trim() || "Archived by user")}
            >
              {archiveMutation.isPending ? t("Archiving...") : t("Confirm Archive")}
            </Button>
          </div>
        </div>
      )}

      {/* Revisions Timeline */}
      <div className="space-y-3">
        <h3 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          {t("Revision Log ({count})", { count: auditLogs.length })}
        </h3>

        {isLoading ? (
          <div className="space-y-2 py-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-[var(--border)]">
            {auditLogs.map((log) => (
              <div key={log.id} className="relative">
                <span className="absolute -left-6 top-2 w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--surface)]" />

                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      {t("Revision {revision} · {action}", {
                        revision: log.revision,
                        action:
                          log.action === "create"
                            ? t("CREATE")
                            : log.action === "update"
                            ? t("UPDATE")
                            : log.action.toUpperCase(),
                      })}
                    </span>
                    <span className="text-[10px] text-[var(--text-faint)] font-mono">
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>

                  {log.reason && (
                    <div className="text-xs text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 rounded-[var(--radius-sm)]">
                      <span className="text-[var(--text-faint)] font-medium">{t("Reason: ")}</span>
                      <span>{log.reason}</span>
                    </div>
                  )}

                  {log.changed_fields && log.changed_fields.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {log.changed_fields.map((f) => (
                        <span
                          key={f}
                          className="text-[10px] rounded-[4px] bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.5 text-[var(--text)] font-mono"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {log.before && log.after && log.changed_fields && log.changed_fields.length > 0 && (
                    <details className="group pt-1 border-t border-[var(--border)] text-[11px]">
                      <summary className="cursor-pointer select-none font-semibold text-[var(--accent-text)] hover:underline list-none flex items-center gap-1">
                        <span>{t("Show exact changes ({count})", { count: log.changed_fields.length })}</span>
                      </summary>
                      <div className="mt-2 space-y-1.5 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] p-2.5">
                        {log.changed_fields.map((field) => {
                          const beforeVal =
                            log.before && field in log.before
                              ? String((log.before as Record<string, unknown>)[field] ?? "—")
                              : "—";
                          const afterVal =
                            log.after && field in log.after
                              ? String((log.after as Record<string, unknown>)[field] ?? "—")
                              : "—";
                          return (
                            <div
                              key={field}
                              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                            >
                              <span className="font-mono text-[var(--text-muted)] capitalize">
                                {field.replace(/_/g, " ")}:
                              </span>
                              <span className="line-through text-[var(--negative)] font-mono break-all">
                                {beforeVal || "—"}
                              </span>
                              <ArrowRight className="w-3 h-3 text-[var(--text-faint)] shrink-0" />
                              <span className="font-semibold text-[var(--positive)] font-mono break-all">
                                {afterVal || "—"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const TransactionAuditDrawer: React.FC<TransactionAuditDrawerProps> = ({
  transaction,
  isOpen,
  onClose,
  onTransactionUpdated,
}) => {
  const { t } = useI18n();
  return (
    <DrawerShell
      open={Boolean(isOpen && transaction)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("Transaction Inspector")}
      description={t("Edit, archive, or inspect immutable ledger revisions.")}
      icon={<History className="w-4 h-4" />}
      footer={
        <p className="text-[11px] text-[var(--text-faint)] text-center leading-relaxed">
          {t("Accounting rule: posted history is never overwritten; edits post offsetting reversals.")}
        </p>
      }
    >
      {transaction && (
        <TransactionInspectorBody
          key={`${transaction.id}-${transaction.version}`}
          transaction={transaction}
          onTransactionUpdated={onTransactionUpdated}
        />
      )}
    </DrawerShell>
  );
};
