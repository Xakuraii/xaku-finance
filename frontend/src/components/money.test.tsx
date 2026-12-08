import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CurrencyProvider } from "@/lib/currency-context";
import { MoneyDisplay } from "./money";

describe("MoneyDisplay", () => {
  it("keeps a negative balance signed even when a leading plus sign is optional", () => {
    render(<MoneyDisplay amountMinor={-1250} />);
    expect(screen.getByText("-12.50")).toBeInTheDocument();
  });

  it("keeps custom currencies in their native currency and precision", () => {
    render(
      <CurrencyProvider>
        <MoneyDisplay amountMinor={-1234} currency="KWD" minorUnit={3} />
      </CurrencyProvider>
    );
    expect(screen.getByText("-1.234")).toBeInTheDocument();
    expect(screen.getByText("KWD")).toBeInTheDocument();
  });
});
