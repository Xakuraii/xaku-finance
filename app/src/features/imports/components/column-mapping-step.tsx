import React from "react";
import { ArrowLeft, ArrowRight, Table2 } from "lucide-react";
import { ColumnMapping } from "../types";
import { Button, Field, SelectInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-context";

interface ColumnMappingStepProps {
  headers: string[];
  mapping: ColumnMapping;
  onChange: (mapping: ColumnMapping) => void;
  onNext: () => void;
  onBack: () => void;
}

export const ColumnMappingStep: React.FC<ColumnMappingStepProps> = ({
  headers,
  mapping,
  onChange,
  onNext,
  onBack,
}) => {
  const { t } = useI18n();
  const handleChange = (field: keyof ColumnMapping, value: string) => {
    onChange({
      ...mapping,
      [field]: value,
    });
  };

  const isValid = Boolean(mapping.date && mapping.amount && mapping.title);

  return (
    <div data-testid="column-mapping-step" className="space-y-5">
      <div>
        <h4 className="font-semibold text-sm text-[var(--text)] flex items-center gap-2">
          <Table2 className="w-4 h-4 text-[var(--accent-text)]" />
          {t("Map Statement Columns")}
        </h4>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          {t("Match your CSV/spreadsheet headers to XakuFinance transaction fields.")}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[var(--surface-raised)] p-4 rounded-[var(--radius-md)] border border-[var(--border)]">
        <Field label={t("Date Column")} required>
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              data-testid="select-date-column"
              value={mapping.date}
              onChange={(e) => handleChange("date", e.target.value)}
            >
              <option value="">{t("Select column...")}</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>

        <Field label={t("Amount Column")} required>
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              data-testid="select-amount-column"
              value={mapping.amount}
              onChange={(e) => handleChange("amount", e.target.value)}
            >
              <option value="">{t("Select column...")}</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>

        <Field label={t("Title / Description Column")} required>
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              data-testid="select-title-column"
              value={mapping.title}
              onChange={(e) => handleChange("title", e.target.value)}
            >
              <option value="">{t("Select column...")}</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>

        <Field label={t("Category Column (Optional)")}>
          {({ id, describedBy }) => (
            <SelectInput
              id={id}
              aria-describedby={describedBy}
              data-testid="select-category-column"
              value={mapping.category || ""}
              onChange={(e) => handleChange("category", e.target.value)}
            >
              <option value="">{t("None (leave uncategorized)")}</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onBack}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          {t("Back")}
        </Button>

        <Button
          type="button"
          data-testid="mapping-next-btn"
          variant="primary"
          size="md"
          disabled={!isValid}
          onClick={onNext}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          {t("Proceed to Review")}
        </Button>
      </div>
    </div>
  );
};
