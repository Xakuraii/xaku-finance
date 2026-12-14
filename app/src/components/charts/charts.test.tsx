import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ChartCard,
  FinancialLineAreaChart,
  GroupedBarChart,
  DivergingBarChart,
  WaterfallChart,
  RankedHorizontalBarChart,
  FinancialDonutChart,
  StackedComparisonBar,
  KpiSparkline,
  CashFlowForecastChart,
  parseNullableNumber,
  formatCompactAxis,
} from "./index";

describe("Financial Data Visualization System", () => {
  it("parses nullable financial numbers without turning missing values into zero", () => {
    expect(parseNullableNumber(null)).toBeNull();
    expect(parseNullableNumber(undefined)).toBeNull();
    expect(parseNullableNumber("")).toBeNull();
    expect(parseNullableNumber("1,250.50")).toBe(1250.5);
    expect(parseNullableNumber("0.00")).toBe(0);
    expect(formatCompactAxis(150_000_000, "KHR")).toBe("៛150.0M");
    expect(formatCompactAxis(-2500, "USD")).toBe("-$2.5k");
  });

  it("handles single-point, zero, negative, and null-gap datasets in FinancialLineAreaChart", () => {
    const onInspect = vi.fn();
    const { rerender } = render(
      <FinancialLineAreaChart
        labels={["2026-11-01"]}
        series={[{ key: "nw", label: "Net Worth", color: "var(--chart-1)", values: [0] }]}
        ariaLabel="Single point chart"
        onPointInspect={onInspect}
      />
    );
    expect(screen.getByRole("img", { name: "Single point chart" })).toBeInTheDocument();

    rerender(
      <FinancialLineAreaChart
        labels={["2026-09", "2026-10", "2026-11", "2026-12"]}
        series={[
          {
            key: "nw",
            label: "Net Worth",
            color: "var(--chart-1)",
            values: [-250, null, 1200, 1500],
          },
        ]}
        ariaLabel="Multi point chart"
        onPointInspect={onInspect}
      />
    );

    const app = screen.getByRole("application");
    fireEvent.keyDown(app, { key: "ArrowRight" });
    expect(onInspect).toHaveBeenCalledWith(0);
    expect(screen.getByRole("status")).toHaveTextContent("-$250.00");

    fireEvent.keyDown(app, { key: "ArrowRight" });
    expect(screen.getByRole("status")).toHaveTextContent("No data");
  });

  it("renders GroupedBarChart, DivergingBarChart, WaterfallChart, RankedHorizontalBarChart, StackedComparisonBar", () => {
    const onSelect = vi.fn();
    render(
      <div>
        <GroupedBarChart
          data={[
            { label: "2026-10", income: 3000, expense: 3400, net: -400 },
            { label: "2026-11", income: 3200, expense: 2000, net: 1200 },
          ]}
        />
        <DivergingBarChart
          items={[
            { key: "in", label: "Inflows", value: 3200, tone: "positive" },
            { key: "out", label: "Outflows", value: -2000, tone: "negative" },
          ]}
        />
        <WaterfallChart
          steps={[
            { key: "cash", label: "Cash", value: 1500, kind: "start" },
            { key: "bills", label: "Bills", value: -300, kind: "delta" },
            { key: "safe", label: "Safe", value: 1200, kind: "total" },
          ]}
        />
        <RankedHorizontalBarChart
          items={[
            {
              key: "food",
              label: "Extremely Long Category Name For Groceries And Household Essentials",
              value: 450,
              displayValue: "$450.00",
              percentage: 60,
            },
          ]}
          onSelectItem={onSelect}
        />
        <StackedComparisonBar
          ariaLabel="Debt principal breakdown"
          segments={[
            { key: "paid", label: "Paid", value: 600, displayValue: "$600.00", color: "var(--positive)" },
            { key: "rem", label: "Remaining", value: 400, displayValue: "$400.00", color: "var(--negative)" },
          ]}
        />
      </div>
    );

    expect(screen.getByRole("img", { name: "Income vs Expense grouped bar chart" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Waterfall calculation chart" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Extremely Long Category Name/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: "Debt principal breakdown" })).toBeInTheDocument();
  });

  it("collapses >6 categories into Other in FinancialDonutChart and switches ChartCard table view", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      key: `cat-${i}`,
      label: `Category ${i + 1}`,
      value: 100,
      percentage: 11.1,
      displayValue: "$100.00",
    }));

    render(
      <ChartCard
        title="Spending"
        tableView={<div>Accessible Table Fallback</div>}
      >
        <FinancialDonutChart items={many} centerValue="$900.00" />
      </ChartCard>
    );

    expect(screen.getByLabelText(/Other \(3\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View accessible data table" }));
    expect(screen.getByText("Accessible Table Fallback")).toBeInTheDocument();
  });

  it("renders KpiSparkline and switches CashFlowForecastChart metrics interactively", () => {
    render(
      <div>
        <KpiSparkline
          values={[1200, 1450, 1380, 1890]}
          tone="positive"
          ariaLabel="Balance trend sparkline"
        />
        <CashFlowForecastChart
          data={[
            { label: "Jul", income: 8420, expense: 5360, net: 3060 },
            { label: "Aug", income: 6800, expense: 4200, net: 2600 },
          ]}
          totalIncome={15220}
          totalExpense={9560}
          netCashFlow={5660}
        />
      </div>
    );

    expect(screen.getByRole("img", { name: "Balance trend sparkline" })).toBeInTheDocument();
    const expenseTab = screen.getByRole("button", { name: /Total expenses/i });
    fireEvent.click(expenseTab);
    expect(expenseTab).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: /Cash flow forecast column chart \(Total expenses\)/i })).toBeInTheDocument();
  });
});
