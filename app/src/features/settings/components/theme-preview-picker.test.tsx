import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeProvider } from "@/lib/theme-context";
import { ThemePreviewPicker } from "./theme-preview-picker";

describe("ThemePreviewPicker", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders Light, Dark, and System preview cards and updates theme selection", () => {
    const onThemeSelected = vi.fn();
    render(
      <ThemeProvider>
        <ThemePreviewPicker onThemeSelected={onThemeSelected} />
      </ThemeProvider>
    );

    const lightBtn = screen.getByTestId("theme-preview-light");
    const darkBtn = screen.getByTestId("theme-preview-dark");
    const systemBtn = screen.getByTestId("theme-preview-system");

    expect(lightBtn).toBeInTheDocument();
    expect(darkBtn).toBeInTheDocument();
    expect(systemBtn).toBeInTheDocument();

    fireEvent.click(lightBtn);
    expect(onThemeSelected).toHaveBeenCalledWith("light");
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(systemBtn);
    expect(onThemeSelected).toHaveBeenCalledWith("system");
    expect(systemBtn).toHaveAttribute("aria-pressed", "true");
  });
});
