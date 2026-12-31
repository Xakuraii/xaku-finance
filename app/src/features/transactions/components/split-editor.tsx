import React from "react";
import { Plus, Trash2, AlertCircle, Wand2 } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { Button, SelectInput, TextInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

export interface SplitItem {
  category_id?: string;
  amount: number | string; // raw decimal string preferred while typing, or minor units if number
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

function toMinorUnits(amount: number | string): number {
  if (typeof amount === "number") return amount;
  const cleaned = String(amount || "").replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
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
  const sumMinor = value.reduce((sum, item) => sum + toMinorUnits(item.amount), 0);
  const diffMinor = total - sumMinor;
  const isBalanced = diffMinor === 0;

  const handleAddSplit = () => {
    const nextStr = diffMinor > 0 ? (diffMinor / 100).toFixed(2) : "";
    onChange([
      ...value,
      {
        category_id: categories[0]?.id || "",
        amount: nextStr,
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

  const handleFillRemaining = (index: number) => {
    const current = toMinorUnits(value[index].amount);
    const next = Math.max(0, current + diffMinor);
    handleUpdateSplit(index, { amount: (next / 100).toFixed(2) });
  };

  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--text)] border-b border-[var(--border)] pb-2">
        <span>{t("Split Allocations")}</span>
        <span className="font-tabular text-[var(--text-muted)]">
          {t("Total: {amount}", { amount: formatMoney(total, currency) })}
        </span>
      </div>

      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
        {t("Split one receipt across multiple categories. Use the item note to remember what each part was for (e.g., soap, rice, delivery).")}
      </p>

      <div className="space-y-2">
        {value.map((split, idx) => {
          const displayVal =
            typeof split.amount === "number"
              ? split.amount === 0
                ? ""
                : (split.amount / 100).toString()
              : String(split.amount);

          return (
            <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <SelectInput
                compact
                value={split.category_id || ""}
                onChange={(e) => handleUpdateSplit(idx, { category_id: e.target.value })}
                className="flex-1 min-w-[130px] bg-[var(--surface)]"
                aria-label={t("Split {index} category", { index: idx + 1 })}
              >
                <option value="">{t("Select Category")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </SelectInput>

              <div className="flex items-center gap-1 w-36 shrink-0">
                <TextInput
                  compact
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={displayVal}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (/^\d*(\.\d{0,2})?$/.test(next)) {
                      handleUpdateSplit(idx, { amount: next });
                    }
                  }}
                  className="bg-[var(--surface)] font-tabular"
                  aria-label={t("Split {index} amount", { index: idx + 1 })}
                />
                {!isBalanced && (
                  <button
                    type="button"
                    onClick={() => handleFillRemaining(idx)}
                    title={t("Fill remaining balance")}
                    aria-label={t("Fill remaining balance")}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-text)] hover:border-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <Wand2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              <TextInput
                compact
                type="text"
                placeholder={t("Item note (e.g. rice)")}
                value={split.memo || ""}
                onChange={(e) => handleUpdateSplit(idx, { memo: e.target.value })}
                className="flex-1 min-w-[120px] bg-[var(--surface)]"
                aria-label={t("Split {index} item note", { index: idx + 1 })}
              />

              <button
                type="button"
                onClick={() => handleRemoveSplit(idx)}
                className="text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer p-1 transition-colors shrink-0"
                aria-label={t("Remove split")}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
