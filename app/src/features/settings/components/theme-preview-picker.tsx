import React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { ThemeMode, useTheme } from "@/lib/theme-context";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

interface ThemeOptionCardProps {
  mode: ThemeMode;
  title: string;
  subtitle: string;
  activeLabel: string;
  selected: boolean;
  onSelect: (e: React.MouseEvent<HTMLButtonElement>) => void;
  preview: React.ReactNode;
}

const ThemeOptionCard: React.FC<ThemeOptionCardProps> = ({
  mode,
  title,
  subtitle,
  activeLabel,
  selected,
  onSelect,
  preview,
}) => (
  <button
    type="button"
    data-testid={`theme-preview-${mode}`}
    aria-pressed={selected}
    onClick={onSelect}
    className={cn(
      "group relative flex flex-col text-left rounded-[var(--radius-lg)] border p-3 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
      selected
        ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-border)]"
        : "border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
    )}
  >
    {/* Mini Desktop Shell Swatch Preview */}
    <div className="w-full h-24 rounded-[var(--radius-md)] border border-[var(--border)] overflow-hidden mb-3 relative">
      {preview}
      {selected && (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#F0B90B] text-[#0B0E11] shadow-xs"
        >
          <Check className="w-3 h-3 stroke-[2.5]" />
        </span>
      )}
    </div>

    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 font-semibold text-xs text-[var(--text)]">
        {mode === "light" ? (
          <Sun className="w-3.5 h-3.5 text-[var(--accent-text)]" />
        ) : mode === "dark" ? (
          <Moon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
        ) : (
          <Monitor className="w-3.5 h-3.5 text-[var(--accent-text)]" />
        )}
        <span>{title}</span>
      </div>
      {selected && (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
          {activeLabel}
        </span>
      )}
    </div>
    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] leading-snug">{subtitle}</p>
  </button>
);

export interface ThemePreviewPickerProps {
  onThemeSelected?: (mode: ThemeMode) => void;
}

export const ThemePreviewPicker: React.FC<ThemePreviewPickerProps> = ({
  onThemeSelected,
}) => {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();

  const handleSelect = (mode: ThemeMode, e: React.MouseEvent<HTMLButtonElement>) => {
    setTheme(mode, e.currentTarget);
    onThemeSelected?.(mode);
  };

  return (
    <div
      role="group"
      aria-label={t("Interface theme appearance")}
      className="grid grid-cols-1 sm:grid-cols-3 gap-3"
    >
      <ThemeOptionCard
        mode="light"
        title={t("Alabaster Light")}
        subtitle={t("Warm #F6F4EF paper canvas with dark-gold contrast.")}
        activeLabel={t("Active")}
        selected={theme === "light"}
        onSelect={(e) => handleSelect("light", e)}
        preview={
          <div className="h-full w-full flex bg-[#F6F4EF] text-[#111827]">
            <div className="w-7 h-full bg-[#FFFFFF] border-r border-[#E2DDD2] p-1.5 flex flex-col gap-1">
              <div className="h-2.5 w-2.5 rounded-sm bg-[#F0B90B]" />
              <div className="h-1 w-full rounded bg-[#111827]/15 mt-1" />
              <div className="h-1 w-3/4 rounded bg-[#111827]/10" />
            </div>
            <div className="flex-1 p-2 space-y-1.5">
              <div className="h-2 w-12 rounded bg-[#111827]/20" />
              <div className="grid grid-cols-2 gap-1.5">
                <div className="h-8 rounded bg-[#FFFFFF] border border-[#E2DDD2] p-1">
                  <div className="h-1 w-5 rounded bg-[#8A6508]/60" />
                  <div className="h-2 w-8 rounded bg-[#111827]/75 mt-1" />
                </div>
                <div className="h-8 rounded bg-[#FFFFFF] border border-[#E2DDD2] p-1">
                  <div className="h-1 w-5 rounded bg-[#059669]/60" />
                  <div className="h-2 w-8 rounded bg-[#111827]/75 mt-1" />
                </div>
              </div>
              <div className="h-5 rounded bg-[#FFFFFF] border border-[#E2DDD2]" />
            </div>
          </div>
        }
      />

      <ThemeOptionCard
        mode="dark"
        title={t("Obsidian Dark")}
        subtitle={t("Deep #0B0E11 canvas with layered charcoal cards.")}
        activeLabel={t("Active")}
        selected={theme === "dark"}
        onSelect={(e) => handleSelect("dark", e)}
        preview={
          <div className="h-full w-full flex bg-[#0B0E11] text-[#F3F4F6]">
            <div className="w-7 h-full bg-[#12161C] border-r border-[#232A35] p-1.5 flex flex-col gap-1">
              <div className="h-2.5 w-2.5 rounded-sm bg-[#F0B90B]" />
              <div className="h-1 w-full rounded bg-white/20 mt-1" />
              <div className="h-1 w-3/4 rounded bg-white/10" />
            </div>
            <div className="flex-1 p-2 space-y-1.5">
              <div className="h-2 w-12 rounded bg-white/25" />
              <div className="grid grid-cols-2 gap-1.5">
                <div className="h-8 rounded bg-[#12161C] border border-[#232A35] p-1">
                  <div className="h-1 w-5 rounded bg-[#F0B90B]/70" />
                  <div className="h-2 w-8 rounded bg-white/80 mt-1" />
                </div>
                <div className="h-8 rounded bg-[#12161C] border border-[#232A35] p-1">
                  <div className="h-1 w-5 rounded bg-[#10B981]/70" />
                  <div className="h-2 w-8 rounded bg-white/80 mt-1" />
                </div>
              </div>
              <div className="h-5 rounded bg-[#181E26] border border-[#232A35]" />
            </div>
          </div>
        }
      />

      <ThemeOptionCard
        mode="system"
        title={t("System Sync")}
        subtitle={t("Automatically tracks Windows light or dark mode.")}
        activeLabel={t("Active")}
        selected={theme === "system"}
        onSelect={(e) => handleSelect("system", e)}
        preview={
          <div className="h-full w-full grid grid-cols-2">
            <div className="bg-[#F6F4EF] p-2 space-y-1.5 border-r border-[#888]/30">
              <div className="h-2 w-7 rounded bg-[#111827]/25" />
              <div className="h-10 rounded bg-[#FFFFFF] border border-[#E2DDD2] p-1">
                <div className="h-1.5 w-4 rounded bg-[#8A6508]" />
                <div className="h-2 w-6 rounded bg-[#111827]/70 mt-1.5" />
              </div>
              <div className="h-4 rounded bg-[#FFFFFF] border border-[#E2DDD2]" />
            </div>
            <div className="bg-[#0B0E11] p-2 space-y-1.5">
              <div className="h-2 w-7 rounded bg-white/25" />
              <div className="h-10 rounded bg-[#12161C] border border-[#232A35] p-1">
                <div className="h-1.5 w-4 rounded bg-[#F0B90B]" />
                <div className="h-2 w-6 rounded bg-white/75 mt-1.5" />
              </div>
              <div className="h-4 rounded bg-[#181E26] border border-[#232A35]" />
            </div>
          </div>
        }
      />
    </div>
  );
};
