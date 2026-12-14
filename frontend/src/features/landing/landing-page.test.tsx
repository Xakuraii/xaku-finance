import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LandingPage } from "./landing-page";

describe("LandingPage", () => {
  it("renders money-flow hero, download CTAs, and switches interactive preview tabs and currency modes", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /master your money\. own your financial future\./i })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /Download XakuFinance_1\.0\.0_x64-setup\.exe/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/Xakuraii/xaku-finance/releases/download/v1.0.0/XakuFinance_1.0.0_x64-setup.exe"
    );

    // Switch top currency mode inside Money Flow preview
    fireEvent.click(screen.getByRole("button", { name: "KHR" }));
    expect(screen.getByText(/116,440 KHR \/ day/i)).toBeInTheDocument();

    // Switch preview to Ledger Splits
    fireEvent.click(screen.getByRole("button", { name: "Ledger Splits" }));
    expect(screen.getByText(/Balanced multi-account posting/i)).toBeInTheDocument();

    // Switch preview to FX & Earmarks and adjust rate
    fireEvent.click(screen.getByRole("button", { name: "FX & Earmarks" }));
    expect(screen.getByText(/1,640,000 KHR/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "4,150 KHR" }));
    expect(screen.getByText(/1 USD = 4,150 KHR/i)).toBeInTheDocument();

    // Switch preview to Local Vault
    fireEvent.click(screen.getByRole("button", { name: "Local Vault" }));
    expect(screen.getByText(/SQLCipher 4 \(AES-256\)/i)).toBeInTheDocument();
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
  });
});
