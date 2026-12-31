import React from "react";
import { Languages } from "lucide-react";
import { useI18n } from "@/lib/i18n/i18n-context";
import { cn } from "@/lib/utils";

/** Compact EN | ខ្មែរ toggle used in the desktop toolbar and landing header. */
export const LanguageSwitcher: React.FC<{ className?: string }> = ({ className }) => {
  const { language, setLanguage } = useI18n();
  const isKhmer = language === "km";

  return (
    <button
      type="button"
      onClick={() => setLanguage(isKhmer ? "en" : "km")}
      lang={isKhmer ? "en" : "km"}
      aria-label={isKhmer ? "Switch language to English" : "ប្តូរភាសាទៅជាភាសាខ្មែរ"}
      title={isKhmer ? "English" : "ភាសាខ្មែរ"}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2 text-[11px] font-semibold text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
        className
      )}
    >
      <Languages className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{isKhmer ? "EN" : "ខ្មែរ"}</span>
    </button>
  );
};
