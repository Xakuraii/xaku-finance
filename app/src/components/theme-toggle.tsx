import React from "react";
import { Sun, Moon, Laptop } from "lucide-react";
import { ThemeMode, useTheme } from "@/lib/theme-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

export type { ThemeMode };

interface ThemeToggleProps {
  value?: ThemeMode;
  onChange?: (theme: ThemeMode) => void;
  className?: string;
}

const OPTIONS: Array<{
  value: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Laptop },
];

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  value,
  onChange,
  className = "",
}) => {
  const { theme: contextTheme, setTheme } = useTheme();
  const { t } = useI18n();
  const selected = value ?? contextTheme;

  const handleSelect = (nextMode: ThemeMode, button: HTMLButtonElement) => {
    setTheme(nextMode, button);
    onChange?.(nextMode);
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("Theme selection")}
      className={cn(
        "inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-1",
        className
      )}
    >
      {OPTIONS.map(({ value: optValue, label, Icon }) => {
        const active = selected === optValue;
        return (
          <button
            key={optValue}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={(event) => handleSelect(optValue, event.currentTarget)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              active
                ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-xs font-semibold"
                : "text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{t(label)}</span>
          </button>
        );
      })}
    </div>
  );
};
