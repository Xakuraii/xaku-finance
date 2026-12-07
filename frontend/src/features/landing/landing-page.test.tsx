import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LandingPage } from "./landing-page";

describe("LandingPage", () => {
  it("renders introduction, download CTAs, and switches interactive preview tabs", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /own your money on your own machine/i })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Download XakuFinance_1\.0\.0_x64-setup\.exe/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/Xakuraii/xaku-finance/releases/download/v1.0.0/XakuFinance_1.0.0_x64-setup.exe"
    );

    // Switch preview to USD / KHR FX and change rate
    fireEvent.click(screen.getByRole("button", { name: "USD / KHR FX" }));
    expect(screen.getByText(/1,640,000 KHR/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "4,150 KHR" }));
    expect(screen.getByText(/1 USD = 4,150 KHR/i)).toBeInTheDocument();

    // Switch preview to Local Vault
    fireEvent.click(screen.getByRole("button", { name: "Local Vault" }));
    expect(screen.getByText(/SQLCipher 4 \(AES-256\)/i)).toBeInTheDocument();
  });

  it("switches capability tabs and installer packages cleanly", () => {
    render(<LandingPage />);

    fireEvent.click(screen.getByRole("tab", { name: "SQLCipher & Portable Backups" }));
    expect(
      screen.getByRole("heading", {
        name: /256-bit local encryption with zero servers, zero accounts, zero rent/i,
      })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Windows Package \(\.msi\)/i }));
    expect(
      screen.getByRole("link", { name: /Download XakuFinance_1\.0\.0_x64_en-US\.msi/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/Xakuraii/xaku-finance/releases/download/v1.0.0/XakuFinance_1.0.0_x64_en-US.msi"
    );
  });
});
