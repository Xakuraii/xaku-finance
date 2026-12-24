import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Shield, AlertCircle } from "lucide-react";
import { Account } from "@/features/accounts/types";
import { SavingsGoal } from "@/features/savings/api/savings-api";
import {
  EmergencyFundStatus,
  updateEmergencyFundConfig,
} from "../api/emergency-fund-api";
import {
  Button,
  DialogShell,
  Field,
  SegmentedControl,
  SelectInput,
  TextInput,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface EmergencyConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: EmergencyFundStatus;
  accounts: Account[];
  goals: SavingsGoal[];
}

export const EmergencyConfigDialog: React.FC<EmergencyConfigDialogProps> = ({
  open,
  onOpenChange,
  status,
  accounts,
  goals,
}) => {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const activeGoals = goals.filter((g) => !g.is_archived);

  const [targetMonths, setTargetMonths] = useState<number>(status.target_months);
  const [sourceType, setSourceType] = useState<"account" | "goal" | "none">(
    status.designated_account_id
      ? "account"
      : status.designated_goal_id
      ? "goal"
      : "none"
  );
  const [designatedAccountId, setDesignatedAccountId] = useState<string>(
    status.designated_account_id || activeAccounts[0]?.id || ""
  );
  const [designatedGoalId, setDesignatedGoalId] = useState<string>(
    status.designated_goal_id || activeGoals[0]?.id || ""
  );
  const [isOverride, setIsOverride] = useState<boolean>(status.is_override);
  const [overrideAmount, setOverrideAmount] = useState<string>(
    status.override_monthly_expense || ""
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTargetMonths(status.target_months);
      setIsOverride(status.is_override);
      setOverrideAmount(status.override_monthly_expense || "");
      if (status.designated_account_id) {
        setSourceType("account");
        setDesignatedAccountId(status.designated_account_id);
      } else if (status.designated_goal_id) {
        setSourceType("goal");
        setDesignatedGoalId(status.designated_goal_id);
      } else {
        setSourceType("none");
      }
      setErrorMessage(null);
    }
  }, [open, status]);

  const mutation = useMutation({
    mutationFn: updateEmergencyFundConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["emergency-fund-status"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-fund-projection"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : t("Failed to update emergency fund settings.");
      setErrorMessage(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (targetMonths <= 0) {
      setErrorMessage(t("Target months must be at least 1."));
      return;
    }

    if (isOverride) {
      const amt = parseFloat(overrideAmount);
      if (isNaN(amt) || amt <= 0) {
        setErrorMessage(t("Please enter a valid positive monthly expense override."));
        return;
      }
    }

    mutation.mutate({
      target_months: targetMonths,
      designated_account_id: sourceType === "account" ? designatedAccountId : "",
      designated_goal_id: sourceType === "goal" ? designatedGoalId : "",
      clear_override: !isOverride,
      monthly_expense_override: isOverride ? overrideAmount : null,
    });
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("Configure Emergency Fund")}
      description={t(
        "Set target months of coverage, essential expense baseline, and backing account or goal."
      )}
      icon={<Shield className="w-4 h-4" />}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-[var(--negative-bg)] border border-[var(--negative-border)] rounded-[var(--radius-md)] flex items-center gap-2 text-xs text-[var(--negative)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Field label={t("Target Coverage (Months)")}>
          {({ id, describedBy }) => (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-2">
                {[3, 6, 9, 12].map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="sm"
                    variant={targetMonths === m ? "primary" : "secondary"}
                    onClick={() => setTargetMonths(m)}
                  >
                    {t("{months} Months", { months: m })}
                  </Button>
                ))}
              </div>
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="number"
                min={1}
                max={60}
                value={targetMonths}
                onChange={(e) => setTargetMonths(parseInt(e.target.value, 10) || 1)}
                className="font-mono"
              />
            </div>
          )}
        </Field>

        <div className="p-3.5 bg-[var(--surface-raised)] rounded-[var(--radius-md)] border border-[var(--border)] space-y-2.5">
          <div className="text-xs font-semibold text-[var(--text)]">
            {t("Monthly Essential Expenses Source")}
          </div>
          <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-secondary)]">
            <input
              type="radio"
              name="expense-source"
              checked={!isOverride}
              onChange={() => setIsOverride(false)}
              className="accent-[var(--accent)]"
            />
            <span>
              {t("Computed from 90-day history (${amount}/mo)", {
                amount: status.computed_monthly_expense,
              })}
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-secondary)]">
            <input
              type="radio"
              name="expense-source"
              checked={isOverride}
              onChange={() => setIsOverride(true)}
              className="accent-[var(--accent)]"
            />
            <span>{t("Manual Override")}</span>
          </label>

          {isOverride && (
            <div className="pt-1">
              <TextInput
                type="number"
                step="0.01"
                min="0.01"
                placeholder={t("e.g. 500.00")}
                value={overrideAmount}
                onChange={(e) => setOverrideAmount(e.target.value)}
                className="font-mono"
              />
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                {t("Explicitly override computed essential spending with your own baseline.")}
              </p>
            </div>
          )}
        </div>

        <Field label={t("Backing Savings Source")}>
          {({ id, describedBy }) => (
            <div className="space-y-2.5">
              <SegmentedControl
                value={sourceType}
                onChange={(val) => setSourceType(val as "account" | "goal" | "none")}
                options={[
                  { value: "account", label: t("Bank Account") },
                  { value: "goal", label: t("Savings Goal") },
                  { value: "none", label: t("None") },
                ]}
                className="w-full"
                ariaLabel={t("Backing savings source")}
              />

              {sourceType === "account" && (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={designatedAccountId}
                  onChange={(e) => setDesignatedAccountId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.account_type})
                    </option>
                  ))}
                </SelectInput>
              )}

              {sourceType === "goal" && (
                <SelectInput
                  id={id}
                  aria-describedby={describedBy}
                  value={designatedGoalId}
                  onChange={(e) => setDesignatedGoalId(e.target.value)}
                >
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} (${g.current_amount} / ${g.target_amount})
                    </option>
                  ))}
                </SelectInput>
              )}
            </div>
          )}
        </Field>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? t("Saving...") : t("Save Configuration")}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
};
