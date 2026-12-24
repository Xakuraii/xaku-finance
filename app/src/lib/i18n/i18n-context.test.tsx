import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider, translate, useI18n } from "./i18n-context";
import { LanguageSwitcher } from "@/components/ui/language-switcher";

const Probe = () => {
  const { language, t } = useI18n();
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <h1>{t("Master your money. Own your financial future.")}</h1>
      <span data-testid="interp">{t("{count} days left in period", { count: 12 })}</span>
      <LanguageSwitcher />
    </div>
  );
};

describe("I18nProvider & LanguageSwitcher", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en";
  });

  it("defaults to English and interpolates placeholders", () => {
    expect(translate("en", "Dashboard")).toBe("Dashboard");
    expect(translate("km", "Dashboard")).toBe("ផ្ទាំងគ្រប់គ្រង");
    expect(translate("km", "Unknown source key")).toBe("Unknown source key");
  });

  it("switches to Khmer, persists selection, and updates document lang", () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>
    );

    expect(screen.getByTestId("lang")).toHaveTextContent("en");
    expect(screen.getByRole("heading")).toHaveTextContent(
      "Master your money. Own your financial future."
    );

    fireEvent.click(screen.getByRole("button", { name: "ប្តូរភាសាទៅជាភាសាខ្មែរ" }));

    expect(screen.getByTestId("lang")).toHaveTextContent("km");
    expect(document.documentElement.lang).toBe("km");
    expect(localStorage.getItem("xaku-language")).toBe("km");
    expect(screen.getByRole("heading")).toHaveTextContent(translate("km", "Master your money. Own your financial future."));
    expect(screen.getByTestId("interp")).toHaveTextContent("12");
    expect(screen.getByRole("button", { name: "Switch language to English" })).toBeInTheDocument();
  });
});
