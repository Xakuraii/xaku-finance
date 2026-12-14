import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TransactionsTable } from "./transactions-table";
import { Transaction } from "../types";

function makeTransactions(count: number): Transaction[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `tx-${idx}`,
    account_id: "acc-1",
    account_name: "Checking",
    type: "expense",
    status: "completed",
    amount: "12.50",
    amount_minor: -1250,
    amount_display: "-12.50 USD",
    currency: "USD",
    occurred_on: "2026-12-07",
    title: `Coffee #${idx}`,
    is_split: false,
    splits: [],
    tags: [],
    version: 1,
    is_archived: false,
    created_at: "2026-12-07T00:00:00Z",
    updated_at: "2026-12-07T00:00:00Z",
  }));
}

describe("TransactionsTable virtualization", () => {
  it("renders only a virtualized slice of rows for 5,000 transactions", () => {
    const txs = makeTransactions(5000);
    const onSelect = vi.fn();

    render(
      <TransactionsTable
        transactions={txs}
        isLoading={false}
        onSelectTransaction={onSelect}
      />
    );

    expect(screen.getByText("Coffee #0")).toBeInTheDocument();
    expect(screen.queryByText("Coffee #4999")).not.toBeInTheDocument();
    const mountedRows = screen.getAllByRole("row");
    expect(mountedRows.length).toBeLessThan(60);
  });
});
