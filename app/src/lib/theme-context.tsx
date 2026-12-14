import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const THEME_STORAGE_KEY = "theme";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemeMode, triggerElement?: HTMLElement | null) => void;
  toggleTheme: (triggerElement?: HTMLElement | null) => void;
}

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return mode;
}

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "dark";
}

function applyResolvedThemeToDom(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (resolved === "dark") {
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
  } else {
    root.classList.remove("dark");
    root.setAttribute("data-theme", "light");
  }
}

const FALLBACK_CONTEXT: ThemeContextValue = {
  theme: "dark",
  resolvedTheme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(FALLBACK_CONTEXT);

interface ViewTransitionLike {
  ready?: Promise<void>;
  finished?: Promise<void>;
  skipTransition?: () => void;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(readStoredTheme);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const activeAnimationRef = useRef<Animation | null>(null);
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null);
  const transitionSeqRef = useRef(0);

  const resolvedTheme = resolveThemeMode(theme, systemPrefersDark);

  useEffect(() => {
    applyResolvedThemeToDom(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const cleanupTransitionDom = useCallback(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    delete root.dataset.themeVt;
    root.style.removeProperty("--theme-vt-duration");
    root.style.removeProperty("--theme-vt-clip-from");
  }, []);

  useEffect(() => {
    return () => {
      activeAnimationRef.current?.cancel();
      activeAnimationRef.current = null;
      activeTransitionRef.current?.skipTransition?.();
      activeTransitionRef.current = null;
      cleanupTransitionDom();
    };
  }, [cleanupTransitionDom]);

  const setTheme = useCallback(
    (nextMode: ThemeMode, triggerElement?: HTMLElement | null) => {
      const nextResolved = resolveThemeMode(nextMode, getSystemPrefersDark());
      const commit = () => {
        setThemeState(nextMode);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, nextMode);
        } catch {
          // Ignore storage errors
        }
        applyResolvedThemeToDom(nextResolved);
      };

      if (typeof document === "undefined" || typeof window === "undefined") {
        commit();
        return;
      }

      const root = document.documentElement;
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const docWithVt = document as Document & {
        startViewTransition?: (cb: () => void) => ViewTransitionLike;
      };

      // Skip animation if resolved visual theme isn't changing, reduced motion is on,
      // or View Transitions API is unsupported.
      if (
        nextResolved === resolvedTheme ||
        reduceMotion ||
        typeof docWithVt.startViewTransition !== "function"
      ) {
        commit();
        return;
      }

      // Cancel any in-flight transition cleanly before starting a new one so rapid
      // clicks never corrupt state or leave stale clip-paths.
      activeAnimationRef.current?.cancel();
      activeAnimationRef.current = null;
      activeTransitionRef.current?.skipTransition?.();
      cleanupTransitionDom();

      const seq = ++transitionSeqRef.current;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);

      let cx = vw / 2;
      let cy = vh / 2;
      if (triggerElement && typeof triggerElement.getBoundingClientRect === "function") {
        const rect = triggerElement.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          cx = rect.left + rect.width / 2;
          cy = rect.top + rect.height / 2;
        }
      }

      const maxRadius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));
      const point = `${(cx / vw) * 100}% ${(cy / vh) * 100}%`;
      const endRadiusPct = (maxRadius / (Math.hypot(vw, vh) / Math.SQRT2)) * 100;
      const startClip = `circle(0% at ${point})`;
      const endClip = `circle(${endRadiusPct}% at ${point})`;
      const durationMs = 520;

      root.dataset.themeVt = "active";
      root.style.setProperty("--theme-vt-duration", `${durationMs}ms`);
      root.style.setProperty("--theme-vt-clip-from", startClip);

      try {
        const transition = docWithVt.startViewTransition(() => {
          flushSync(commit);
        });
        activeTransitionRef.current = transition;

        transition.ready
          ?.then(() => {
            if (transitionSeqRef.current !== seq) return;
            const anim = root.animate(
              { clipPath: [startClip, endClip] },
              {
                duration: durationMs,
                easing: "cubic-bezier(0.4, 0, 0.2, 1)",
                fill: "forwards",
                pseudoElement: "::view-transition-new(root)",
              }
            );
            activeAnimationRef.current = anim;
          })
          .catch(() => {});

        transition.finished
          ?.finally(() => {
            if (transitionSeqRef.current === seq) {
              activeAnimationRef.current = null;
              activeTransitionRef.current = null;
              cleanupTransitionDom();
            }
          })
          .catch(() => {});
      } catch {
        cleanupTransitionDom();
        commit();
      }
    },
    [cleanupTransitionDom, resolvedTheme]
  );

  const toggleTheme = useCallback(
    (triggerElement?: HTMLElement | null) => {
      const next: ThemeMode = resolvedTheme === "dark" ? "light" : "dark";
      setTheme(next, triggerElement);
    },
    [resolvedTheme, setTheme]
  );

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
