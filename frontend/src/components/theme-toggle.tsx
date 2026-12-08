import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Sun, Moon, Laptop } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeToggleProps {
  value?: ThemeMode;
  onChange?: (theme: ThemeMode) => void;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  value,
  onChange,
  className = "",
}) => {
  const [selected, setSelected] = useState<ThemeMode>(() => {
    if (value) return value;
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme") as ThemeMode | null;
      if (stored && ["light", "dark", "system"].includes(stored)) return stored;
    }
    return "system";
  });

  useEffect(() => {
    if (value && value !== selected) {
      setSelected(value);
    }
  }, [value, selected]);

  const applyTheme = (theme: ThemeMode) => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = theme === "dark" || (theme === "system" && prefersDark);

    if (isDark) {
      root.classList.add("dark");
      root.setAttribute("data-theme", "dark");
    } else {
      root.classList.remove("dark");
      root.setAttribute("data-theme", "light");
    }
  };

  const handleSelect = (theme: ThemeMode, button: HTMLButtonElement) => {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const transition = document as Document & { startViewTransition?: (callback: () => void) => { finished: Promise<void>; ready: Promise<void> } };
    const apply = () => {
      setSelected(theme);
      localStorage.setItem("theme", theme);
      applyTheme(theme);
      onChange?.(theme);
    };
    if (!reduceMotion && transition.startViewTransition && root.dataset.magicuiThemeVt !== "active") {
      root.dataset.magicuiThemeVt = "active";
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.style.setProperty("--magicui-theme-toggle-vt-duration", "450ms");
      const point = `${(x / window.innerWidth) * 100}% ${(y / window.innerHeight) * 100}%`;
      const endRadius = (radius / (Math.hypot(window.innerWidth, window.innerHeight) / Math.SQRT2)) * 100;
      const startClip = `circle(0% at ${point})`;
      const endClip = `circle(${endRadius}% at ${point})`;
      root.style.setProperty("--magicui-theme-vt-clip-from", startClip);
      const view = transition.startViewTransition(() => flushSync(apply));
      void view.finished.finally(() => {
        delete root.dataset.magicuiThemeVt;
        root.style.removeProperty("--magicui-theme-toggle-vt-duration");
        root.style.removeProperty("--magicui-theme-vt-clip-from");
      }).catch(() => {});
      void view.ready.then(() => root.animate({ clipPath: [startClip, endClip] }, { duration: 450, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
    } else {
      apply();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme selection"
      className={`inline-flex items-center p-1 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] ${className}`}
    >
      <button
        type="button"
        role="radio"
        aria-checked={selected === "light"}
        onClick={(event) => handleSelect("light", event.currentTarget)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
          selected === "light"
            ? "bg-[var(--surface)] text-[var(--text)] shadow-xs border border-[var(--border)]"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <Sun className="w-3.5 h-3.5" />
        <span>Light</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={selected === "dark"}
        onClick={(event) => handleSelect("dark", event.currentTarget)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
          selected === "dark"
            ? "bg-[var(--surface)] text-[var(--text)] shadow-xs border border-[var(--border)]"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <Moon className="w-3.5 h-3.5" />
        <span>Dark</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={selected === "system"}
        onClick={(event) => handleSelect("system", event.currentTarget)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
          selected === "system"
            ? "bg-[var(--surface)] text-[var(--text)] shadow-xs border border-[var(--border)]"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <Laptop className="w-3.5 h-3.5" />
        <span>System</span>
      </button>
    </div>
  );
};
