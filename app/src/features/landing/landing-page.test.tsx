import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LandingPage } from "./landing-page";

describe("LandingPage", () => {
  it("renders Three.js/GSAP hero without DesktopPreview and updates interactive sample charts", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /master your money\. own your financial future\./i })
    ).toBeInTheDocument();

    // Ensure the removed desktop preview tabs are gone
    expect(screen.queryByRole("button", { name: "Ledger Splits" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "FX & Earmarks" })).not.toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Download XakuFinance_1\.0\.0_x64-setup\.exe/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/Xakuraii/xaku-finance/releases/download/v1.0.0/XakuFinance_1.0.0_x64-setup.exe"
    );

    // Switch live showcase currency mode and inspect interactive forecast chart tabs
    fireEvent.click(screen.getByRole("button", { name: /KHR \(៛\)/i }));
    expect(screen.getAllByText(/9,594,000 ៛/i).length).toBeGreaterThan(0);

    const expenseTab = screen.getByRole("button", { name: /Total expenses/i });
    fireEvent.click(expenseTab);
    expect(expenseTab).toHaveAttribute("aria-pressed", "true");
  });

  it("switches capability tabs with proof tables and installer packages cleanly", () => {
    render(<LandingPage />);

    fireEvent.click(screen.getByRole("tab", { name: /SQLCipher & Portable Backups/i }));
    expect(
      screen.getByRole("heading", {
        name: /256-bit local encryption with zero servers, zero accounts, zero rent/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Argon2id passphrase rekeying/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Windows Package \(\.msi\)/i }));
    expect(
      screen.getByRole("link", { name: /Download XakuFinance_1\.0\.0_x64_en-US\.msi/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/Xakuraii/xaku-finance/releases/download/v1.0.0/XakuFinance_1.0.0_x64_en-US.msi"
    );

    // Security section displays cryptographic protections without speed benchmarks
    expect(screen.getByText(/SQLCipher 4 AES-256 Storage Encryption/i)).toBeInTheDocument();
    expect(screen.queryByText(/Encrypted cold startup/i)).not.toBeInTheDocument();
  });
});
