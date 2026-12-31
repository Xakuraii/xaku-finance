import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme-context";
import { useI18n } from "@/lib/i18n/i18n-context";

interface AnimatedThemeTogglerProps extends React.ComponentPropsWithoutRef<"button"> {
  theme?: "light" | "dark";
  onThemeChange?: (theme: "light" | "dark") => void;
  variant?: "circle";
  duration?: number;
  fromCenter?: boolean;
}

export const AnimatedThemeToggler: React.FC<AnimatedThemeTogglerProps> = ({
  className,
  theme: controlledTheme,
  onThemeChange,
  variant: _variant,
  duration: _duration,
  fromCenter: _fromCenter,
  onClick,
  ...props
}) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const isDark = (controlledTheme ?? resolvedTheme) === "dark";
  const label = isDark ? t("Switch to light theme") : t("Switch to dark theme");

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (controlledTheme !== undefined) {
      onThemeChange?.(isDark ? "light" : "dark");
      return;
    }
    toggleTheme(event.currentTarget);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
        className
      )}
      title={label}
      aria-label={label}
      {...props}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={isDark ? "sun" : "moon"}
          initial={{ opacity: 0, rotate: -35, scale: 0.72 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 35, scale: 0.72 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="inline-flex items-center justify-center"
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
};
