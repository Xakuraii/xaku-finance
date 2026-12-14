import React from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme-context";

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
  const isDark = (controlledTheme ?? resolvedTheme) === "dark";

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
        "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
        className
      )}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      {...props}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
      )}
    </button>
  );
};
