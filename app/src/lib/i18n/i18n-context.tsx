import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { KM_DICTIONARY } from "./km";

export type Language = "en" | "km";

const STORAGE_KEY = "xaku-language";

export type TranslateVars = Record<string, string | number>;
export type TranslateFn = (text: string, vars?: TranslateVars) => string;

interface I18nContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslateFn;
}

function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match
  );
}

/** Translate an English source string into the given language (English passthrough fallback). */
export function translate(language: Language, text: string, vars?: TranslateVars): string {
  const raw = language === "km" ? (KM_DICTIONARY[text] ?? text) : text;
  return interpolate(raw, vars);
}

const DEFAULT_VALUE: I18nContextValue = {
  language: "en",
  setLanguage: () => undefined,
  t: (text, vars) => translate("en", text, vars),
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_VALUE);

function readStoredLanguage(): Language {
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    return stored === "km" ? "km" : "en";
  } catch {
    return "en";
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(readStoredLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const t = useCallback<TranslateFn>(
    (text, vars) => translate(language, text, vars),
    [language]
  );

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
