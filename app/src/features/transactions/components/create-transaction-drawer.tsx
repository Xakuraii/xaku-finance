import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusCircle } from "lucide-react";
import { createTransaction } from "../api";
import { TransactionType, TransactionStatus, SpendingNecessity } from "../types";
import { SplitEditor, SplitItem } from "./split-editor";
import { getAccounts } from "@/features/accounts/api";
import { fetchCategories, fetchTags, CategoryItem } from "@/features/categories/api";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import { formatMinorPlain, parseMoneyInput } from "@/lib/money";
import { localDateString } from "@/lib/format";
import { formatKhr, formatUsd, parseNumeric, useCurrency } from "@/lib/currency-context";
import { TransferDialog } from "@/features/transfers/components/transfer-dialog";
import {
  Button,
  CheckboxField,
  DrawerShell,
  ErrorState,
  Field,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/i18n-context";

interface CreateTransactionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function flattenCategories(
  items: CategoryItem[]
): Array<{ id: string; name: string; kind: "income" | "expense" }> {
  const flat: Array<{ id: string; name: string; kind: "income" | "expense" }> = [];
  for (const item of items) {
    flat.push({ id: item.id, name: item.name, kind: item.kind });
    if (item.children && item.children.length > 0) {
      for (const child of item.children) {
        flat.push({ id: child.id, name: `${item.name} / ${child.name}`, kind: child.kind });
      }
    }
  }
  return flat;
}

export const CreateTransactionDrawer: React.FC<CreateTransactionDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const { usdToKhrRate } = useCurrency();
  const queryClient = useQueryClient();
  const [txType, setTxType] = useState<TransactionType>("expense");
  const [txStatus, setTxStatus] = useState<TransactionStatus>("completed");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [occurredOn, setOccurredOn] = useState(() => localDateString());
  const [categoryId, setCategoryId] = useState("");
  const [necessity, setNecessity] = useState<SpendingNecessity | "">("");
  const [merchant, setMerchant] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [notes, setNotes] = useState("");
  const [isSplit, setIsSplit] = useState(false);
  const [splits, setSplits] = useState<SplitItem[]>([]);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: accounts = [] } = useQuery({
    queryKey: queryKeys.accounts.list(false),
    queryFn: () => getAccounts(false),
    enabled: isOpen,
  });

  const { data: rawCategories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(false),
    enabled: isOpen,
  });

  const { data: existingTags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: fetchTags,
    enabled: isOpen,
  });

  const availableCategories = useMemo(() => {
    const flat = flattenCategories(rawCategories);
    const filtered = flat.filter((c) => c.kind === txType);
    return filtered.length > 0 ? filtered : flat;
  }, [rawCategories, txType]);

  const selectedAccount = accounts.find((a) => a.id === accountId) || accounts[0];
  const currency = selectedAccount?.currency || "USD";
  const minorUnit = selectedAccount?.minor_unit ?? 2;

  const mutation = useMutation({
    mutationFn: createTransaction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["savings-goals"] });
      onClose();
      setTitle("");
      setAmount("");
      setCategoryId("");
      setTagsInput("");
      setNotes("");
      setMerchant("");
      setIsSplit(false);
      setSplits([]);
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      if (err instanceof IpcError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(t("Failed to record transaction. Please verify your inputs."));
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const parsedMoney = parseMoneyInput(amount, minorUnit);
    if (!parsedMoney.ok) {
      setErrorMessage(
        t("Please enter a valid amount (maximum {max} decimal digits).", { max: minorUnit })
      );
      return;
    }

    const currentAccId = accountId || selectedAccount?.id;
    if (!currentAccId) {
      setErrorMessage(t("Please select an account."));
      return;
    }

    let splitsPayload = undefined;
    if (isSplit) {
      if (splits.length < 2) {
        setErrorMessage(t("A split transaction must have at least 2 categories."));
        return;
      }
      splitsPayload = splits.map((s) => ({
        category_id: s.category_id || "",
        amount:
          typeof s.amount === "number"
            ? formatMinorPlain(s.amount, minorUnit)
            : String(s.amount),
        memo: s.memo || "",
      }));
    }

    const parsedTags = tagsInput
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    mutation.mutate({
      type: txType,
      status: txStatus,
      account_id: currentAccId,
      amount: parsedMoney.serialized,
      currency,
      occurred_on: occurredOn,
      title: title.trim(),
      category_id: isSplit ? undefined : categoryId || undefined,
      splits: splitsPayload,
      tags: parsedTags.length > 0 ? parsedTags : undefined,
      necessity: necessity ? necessity : undefined,
      merchant: merchant.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  const parsedPreview = parseMoneyInput(amount, minorUnit);
  const totalMinor = parsedPreview.ok ? parsedPreview.amountMinor : 0;

  return (
    <>
      <DrawerShell
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("Record Transaction")}
      description={t("Every completed transaction posts directly to the double-entry ledger.")}
      icon={<PlusCircle className="w-4 h-4" />}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            form="tx-form"
            variant="primary"
            size="sm"
            loading={mutation.isPending}
          >
            {mutation.isPending ? t("Recording...") : t("Record Transaction")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && <ErrorState message={errorMessage} />}

        <form id="tx-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Type Switcher */}
          <div
            role="group"
            aria-label={t("Transaction type")}
            className="flex rounded-[var(--radius-md)] bg-[var(--surface-raised)] border border-[var(--border)] p-1"
          >
            <button
              type="button"
              aria-pressed={txType === "expense"}
              onClick={() => {
                setTxType("expense");
                setCategoryId("");
              }}
              className={cn(
                "flex-1 py-1.5 text-xs font-medium rounded-[calc(var(--radius-md)-2px)] transition-colors cursor-pointer",
                txType === "expense"
                  ? "bg-[var(--negative-bg)] text-[var(--negative)] font-semibold border border-[var(--negative-border)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              {t("Expense")}
            </button>
            <button
              type="button"
              aria-pressed={txType === "income"}
              onClick={() => {
                setTxType("income");
                setCategoryId("");
              }}
              className={cn(
                "flex-1 py-1.5 text-xs font-medium rounded-[calc(var(--radius-md)-2px)] transition-colors cursor-pointer",
                txType === "income"
                  ? "bg-[var(--positive-bg)] text-[var(--positive)] font-semibold border border-[var(--positive-border)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              {t("Income")}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                setIsTransferOpen(true);
              }}
              className="flex-1 py-1.5 text-xs font-medium rounded-[calc(var(--radius-md)-2px)] transition-colors cursor-pointer text-[var(--text-muted)] hover:text-[var(--accent-text)]"
            >
              {t("Transfer")}
            </button>
          </div>

          {/* Account, Date & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={t("Payment Method")}>
              {({ id }) => (
                <SelectInput
                  id={id}
                  compact
                  value={accountId || selectedAccount?.id || ""}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {accounts.map((acc) => {
                    const methodLabel =
                      acc.storage_group === "bank_phone"
                        ? t("Phone App")
                        : acc.storage_group === "bank_card"
                        ? t("Physical Card")
                        : acc.storage_group === "cash_manual"
                        ? t("Cash (Manual)")
                        : "";
                    const balLabel =
                      acc.currency.toUpperCase() === "KHR"
                        ? formatKhr(parseNumeric(acc.balance))
                        : formatUsd(parseNumeric(acc.balance));
                    return (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {balLabel}
                        {methodLabel ? ` · ${methodLabel}` : ""}
                      </option>
                    );
                  })}
                </SelectInput>
              )}
            </Field>

            <Field label={t("Date")}>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  type="date"
                  required
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                  className="font-mono"
                />
              )}
            </Field>

            <Field label={t("Status")}>
              {({ id }) => (
                <SelectInput
                  id={id}
                  compact
                  value={txStatus}
                  onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                >
                  <option value="completed">{t("Completed")}</option>
                  <option value="pending">{t("Pending")}</option>
                </SelectInput>
              )}
            </Field>
          </div>

          {/* Title & Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={t("Title")} required className="sm:col-span-2">
              {({ id }) => (
                <TextInput
                  id={id}
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("e.g. Weekly Groceries, Monthly Rent")}
                />
              )}
            </Field>

            <Field label={t("Amount")} required>
              {({ id }) => (
                <div className="space-y-1">
                  <div className="relative">
                    <TextInput
                      id={id}
                      type="text"
                      inputMode="decimal"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="pr-12 font-tabular"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--text-muted)] font-mono">
                      {currency}
                    </span>
                  </div>
                  {totalMinor > 0 && usdToKhrRate > 0 && (
                    <p className="text-[11px] font-tabular text-[var(--text-muted)]">
                      ≈{" "}
                      {currency.toUpperCase() === "KHR"
                        ? formatUsd(totalMinor / 10 ** minorUnit / usdToKhrRate)
                        : formatKhr((totalMinor / 10 ** minorUnit) * usdToKhrRate)}
                    </p>
                  )}
                </div>
              )}
            </Field>
          </div>

          {/* Category / Splits */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {t("Category Allocation")}
              </span>
              <CheckboxField
                checked={isSplit}
                onChange={(e) => {
                  setIsSplit(e.target.checked);
                  if (e.target.checked && splits.length === 0) {
                    setSplits([
                      {
                        category_id: availableCategories[0]?.id || "",
                        amount: Math.round(totalMinor * 0.6),
                      },
                      {
                        category_id: availableCategories[1]?.id || "",
                        amount: Math.round(totalMinor * 0.4),
                      },
                    ]);
                  }
                }}
                label={<span className="text-[var(--accent-text)]">{t("Split across categories")}</span>}
              />
            </div>

            {isSplit ? (
              <SplitEditor
                total={totalMinor}
                currency={currency}
                value={splits}
                onChange={setSplits}
                categories={availableCategories}
              />
            ) : (
              <SelectInput
                aria-label={t("Category")}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">{t("Uncategorized")}</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </SelectInput>
            )}
          </div>

          {/* Necessity & Merchant */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Field label={t("Spending Necessity")} optional>
              {({ id }) => (
                <SelectInput
                  id={id}
                  compact
                  value={necessity}
                  onChange={(e) => setNecessity(e.target.value as SpendingNecessity)}
                >
                  <option value="">{t("Unclassified")}</option>
                  <option value="essential">{t("Essential (Needs)")}</option>
                  <option value="important">{t("Important")}</option>
                  <option value="lifestyle">{t("Lifestyle (Wants)")}</option>
                  <option value="unplanned">{t("Unplanned")}</option>
                </SelectInput>
              )}
            </Field>

            <Field label={t("Merchant / Payee")} optional>
              {({ id }) => (
                <TextInput
                  id={id}
                  compact
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder={t("e.g. Supermarket, Landlord")}
                />
              )}
            </Field>
          </div>

          {/* Tags */}
          <Field label={t("Tags")} optional hint={t("Comma-separated labels for spending analytics.")}>
            {({ id, describedBy }) => (
              <div className="space-y-2">
                <TextInput
                  id={id}
                  compact
                  type="text"
                  aria-describedby={describedBy}
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder={t("e.g. home, recurring, deductible")}
                />
                {existingTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {existingTags.slice(0, 12).map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => {
                          const current = tagsInput
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean);
                          if (!current.includes(tag.name)) {
                            setTagsInput([...current, tag.name].join(", "));
                          }
                        }}
                        className="px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--accent)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
                      >
                        #{tag.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Field>

          <Field label={t("Notes")} optional>
            {({ id }) => (
              <TextareaInput
                id={id}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder={t("Additional financial details...")}
              />
            )}
          </Field>
        </form>
      </div>
    </DrawerShell>
    <TransferDialog open={isTransferOpen} onOpenChange={setIsTransferOpen} accounts={accounts} />
    </>
  );
};
