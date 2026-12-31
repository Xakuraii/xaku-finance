import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { createAccount } from "../api";
import { listCurrencies } from "@/features/settings/api/settings-api";
import { AccountStorageGroup, AccountType } from "../types";
import { queryKeys } from "@/lib/query-keys";
import { IpcError } from "@/lib/ipc/client";
import {
  Button,
  CheckboxField,
  DialogShell,
  ErrorState,
  Field,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface CreateAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateAccountDialog: React.FC<CreateAccountDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("checking");
  const [storageGroup, setStorageGroup] = useState<AccountStorageGroup>("bank_phone");
  const [customGroupLabel, setCustomGroupLabel] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [openingBalance, setOpeningBalance] = useState("");
  const [description, setDescription] = useState("");
  const [isSpendable, setIsSpendable] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: currencies = [] } = useQuery({
    queryKey: ["settings", "currencies"],
    queryFn: () => listCurrencies(false),
    enabled: isOpen,
  });

  const mutation = useMutation({
    mutationFn: createAccount,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      onClose();
      setName("");
      setCustomGroupLabel("");
      setOpeningBalance("");
      setDescription("");
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      if (err instanceof IpcError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(t("Failed to create account. Please check your inputs."));
      }
    },
  });

  const handleTypeChange = (type: AccountType) => {
    setAccountType(type);
    if (type === "savings" || type === "investment" || type === "credit_card") {
      setIsSpendable(false);
    } else {
      setIsSpendable(true);
    }
    if (type === "cash") {
      setStorageGroup("cash_manual");
    } else if (type === "credit_card") {
      setStorageGroup("bank_card");
    } else if (type === "checking" || type === "savings" || type === "ewallet") {
      setStorageGroup("bank_phone");
    } else {
      setStorageGroup("other");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    mutation.mutate({
      name: name.trim(),
      account_type: accountType,
      storage_group: storageGroup,
      custom_group_label: customGroupLabel.trim() || null,
      currency,
      opening_balance: openingBalance.trim() ? openingBalance.trim() : undefined,
      is_spendable: accountType === "savings" ? false : isSpendable,
      description: description.trim() || undefined,
    });
  };

  return (
    <DialogShell
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
      title={t("New account")}
      description={t("Choose an account type, native currency, and optional opening balance.")}
      icon={<Wallet className="w-4 h-4" />}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={mutation.isPending}>
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            form="create-account-form"
            variant="primary"
            size="sm"
            loading={mutation.isPending}
          >
            {mutation.isPending ? t("Creating...") : t("Create Account")}
          </Button>
        </>
      }
    >
      <form id="create-account-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && <ErrorState message={errorMessage} />}

        <Field label={t("Account Name")} required>
          {({ id }) => (
            <TextInput
              id={id}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. Main Checking, ABA Mobile, Cash")}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Account Type")}>
            {({ id }) => (
              <SelectInput
                id={id}
                value={accountType}
                onChange={(e) => handleTypeChange(e.target.value as AccountType)}
              >
                <option value="checking">{t("Checking")}</option>
                <option value="savings">{t("Savings")}</option>
                <option value="cash">{t("Cash Wallet")}</option>
                <option value="ewallet">{t("E-Wallet")}</option>
                <option value="credit_card">{t("Credit Card")}</option>
                <option value="investment">{t("Investment")}</option>
                <option value="other">{t("Other")}</option>
              </SelectInput>
            )}
          </Field>

          <Field label={t("Currency")}>
            {({ id }) => (
              <SelectInput
                id={id}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {currencies.length > 0 ? (
                  currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="USD">USD ($)</option>
                    <option value="KHR">KHR (៛)</option>
                  </>
                )}
              </SelectInput>
            )}
          </Field>
        </div>

        <Field
          label={t("Where is this money kept?")}
          hint={t("Groups bank phone apps, physical bank cards, and manual cash separately in USD & KHR.")}
        >
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              value={storageGroup}
              onChange={(e) => setStorageGroup(e.target.value as AccountStorageGroup)}
            >
              <option value="bank_phone">{t("In Bank — Phone App Account")}</option>
              <option value="bank_card">{t("In Bank — Physical Card (Outside Phone)")}</option>
              <option value="cash_manual">{t("Cash (Manual / Wallet)")}</option>
              <option value="other">{t("Other / Investment")}</option>
            </SelectInput>
          )}
        </Field>

        <Field
          label={t("Custom Method Label")}
          optional
          hint={t("Optional custom name for how you hold this money (e.g. Safe Box, Drawer, Crypto Wallet).")}
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              type="text"
              aria-describedby={describedBy}
              value={customGroupLabel}
              onChange={(e) => setCustomGroupLabel(e.target.value)}
              placeholder={t("e.g. Office Safe, Family Envelope")}
            />
          )}
        </Field>

        <Field
          label={t("Opening Balance")}
          optional
          hint={t("Enter the starting balance already held in this account.")}
        >
          {({ id, describedBy }) => (
            <div className="relative">
              <TextInput
                id={id}
                type="text"
                inputMode="decimal"
                aria-describedby={describedBy}
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                placeholder="0.00"
                className="pr-14 font-tabular"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] font-mono">
                {currency}
              </span>
            </div>
          )}
        </Field>

        <CheckboxField
          checked={accountType === "savings" ? false : isSpendable}
          disabled={accountType === "savings"}
          onChange={(e) => setIsSpendable(e.target.checked)}
          label={t("Designate as Spendable")}
          description={t("Included in Safe-to-Spend liquidity calculations.")}
        />

        <Field label={t("Description")} optional>
          {({ id }) => (
            <TextareaInput
              id={id}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder={t("Notes regarding this account...")}
            />
          )}
        </Field>
      </form>
    </DialogShell>
  );
};
