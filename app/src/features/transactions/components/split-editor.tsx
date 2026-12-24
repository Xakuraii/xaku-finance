import React from "react";
import { Plus, Trash2, AlertCircle } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { Button, SelectInput, TextInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface SplitItem {
  category_id?: string;
  amount: number | string; // in minor units if number, or decimal string
  memo?: string;
}

export interface SplitEditorProps {
  total: number; // in minor units
  currency: string;
  value: SplitItem[];
  onChange: (splits: SplitItem[]) => void;
  categories?: { id: string; name: string }[];
  onSave?: () => void;
  isSaving?: boolean;
}

export const SplitEditor: React.FC<SplitEditorProps> = ({
  total,
  currency,
  value,
  onChange,
  categories = [],
  onSave,
  isSaving = false,
}) => {
  const { t } = useI18n();
  const sumMinor = value.reduce((sum, item) => {
    let minor = 0;
    if (typeof item.amount === "number") {
      minor = item.amount;
    } else if (typeof item.amount === "string") {
      const parsed = parseFloat(item.amount);
      if (!Number.isNaN(parsed)) {
        minor = Math.round(parsed * 100);
      }
    }
    return sum + minor;
  }, 0);

  const diffMinor = total - sumMinor;
  const isBalanced = diffMinor === 0;

  const handleAddSplit = () => {
    const nextAmount = Math.max(0, diffMinor);
    onChange([
      ...value,
      {
        category_id: categories[0]?.id || "",
        amount: nextAmount,
        memo: "",
      },
    ]);
  };

  const handleRemoveSplit = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const handleUpdateSplit = (index: number, updates: Partial<SplitItem>) => {
    const updated = value.map((item, i) => (i === index ? { ...item, ...updates } : item));
    onChange(updated);
  };

  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-4">
      <div className="flex items-center justify-between text-xs font-medium text-[var(--text)] border-b border-[var(--border)] pb-2">
        <span>{t("Split Allocations")}</span>
        <span className="font-tabular text-[var(--text-muted)]">
          {t("Total: {amount}", { amount: formatMoney(total, currency) })}
        </span>
      </div>

      <div className="space-y-2">
        {value.map((split, idx) => {
          const splitAmount =
            typeof split.amount === "number"
              ? (split.amount / 100).toFixed(2)
              : String(split.amount || "");

          return (
            <div key={idx} className="flex items-center gap-2">
              <SelectInput
                compact
                value={split.category_id || ""}
                onChange={(e) => handleUpdateSplit(idx, { category_id: e.target.value })}
                className="flex-1 bg-[var(--surface)]"
                aria-label={t("Split {index} category", { index: idx + 1 })}
              >
                <option value="">{t("Select Category")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </SelectInput>

              <div className="relative w-28">
                <TextInput
                  compact
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={splitAmount}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    const minor = Number.isNaN(parsed) ? 0 : Math.round(parsed * 100);
                    handleUpdateSplit(idx, { amount: minor });
                  }}
                  className="bg-[var(--surface)] font-tabular"
                  aria-label={t("Split {index} amount", { index: idx + 1 })}
                />
              </div>

              <TextInput
                compact
                type="text"
                placeholder={t("Memo")}
                value={split.memo || ""}
                onChange={(e) => handleUpdateSplit(idx, { memo: e.target.value })}
                className="w-28 bg-[var(--surface)]"
                aria-label={t("Split {index} memo", { index: idx + 1 })}
              />

              <button
                type="button"
                onClick={() => handleRemoveSplit(idx)}
                className="text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer p-1 transition-colors"
                aria-label={t("Remove split")}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={handleAddSplit}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {t("Add Split Line")}
        </button>

        {!isBalanced && (
          <div className="flex items-center gap-1.5 text-xs text-[var(--warning)]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-tabular font-medium">
              {diffMinor > 0
                ? t("{amount} unallocated", { amount: formatMoney(Math.abs(diffMinor), currency) })
                : t("{amount} over-allocated", { amount: formatMoney(Math.abs(diffMinor), currency) })}
            </span>
          </div>
        )}
      </div>

      {onSave && (
        <div className="pt-2 border-t border-[var(--border)] flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={onSave}
            disabled={!isBalanced || isSaving}
            loading={isSaving}
          >
            {isSaving ? t("Saving...") : t("Save Transaction")}
          </Button>
        </div>
      )}
    </div>
  );
};
