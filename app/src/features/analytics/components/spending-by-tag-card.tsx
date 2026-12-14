import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tag, PieChart, Layers } from "lucide-react";
import { fetchTagAnalytics } from "../api/analytics-api";
import { TagAnalyticsResponse } from "../types";
import { SegmentedControl } from "@/components/ui";
import {
  ChartCard,
  FinancialDonutChart,
  RankedHorizontalBarChart,
  getCategoryColor,
  parseNullableNumber,
} from "@/components/charts";

interface SpendingByTagCardProps {
  initialData?: TagAnalyticsResponse;
  from?: string;
  to?: string;
  currency?: string;
}

const NECESSITY_META: Record<string, { label: string; color: string }> = {
  essential: { label: "Essential", color: "var(--positive)" },
  important: { label: "Important", color: "var(--info)" },
  lifestyle: { label: "Lifestyle", color: "var(--chart-5)" },
  unplanned: { label: "Unplanned", color: "var(--warning)" },
};

const TAB_OPTIONS: Array<{ value: "tags" | "necessity"; label: string; icon: React.ReactNode }> = [
  { value: "tags", label: "Tags", icon: <Tag className="w-3.5 h-3.5" /> },
  { value: "necessity", label: "Necessity", icon: <Layers className="w-3.5 h-3.5" /> },
];

export const SpendingByTagCard: React.FC<SpendingByTagCardProps> = ({
  initialData,
  from,
  to,
  currency,
}) => {
  const [activeTab, setActiveTab] = useState<"tags" | "necessity">("tags");
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<TagAnalyticsResponse>({
    queryKey: ["analytics", "tags", from, to, currency],
    queryFn: () => fetchTagAnalytics({ from, to, currency }),
    initialData,
  });

  const tagList = useMemo(() => data?.by_tag ?? [], [data?.by_tag]);
  const necessityList = useMemo(() => data?.by_necessity ?? [], [data?.by_necessity]);
  const totalExpense = data?.total_expense || "0.00";
  const displayCurrency = data?.currency || currency || "USD";

  const activeItems = useMemo(() => {
    if (activeTab === "tags") {
      return tagList.map((item, idx) => ({
        key: item.tag,
        label: item.tag,
        value: parseNullableNumber(item.amount) ?? 0,
        percentage: Number.isFinite(item.percentage) ? item.percentage : 0,
        displayValue: `${item.amount} ${displayCurrency}`,
        subtitle: `(${item.count} ${item.count === 1 ? "txn" : "txns"})`,
        color: getCategoryColor(idx),
      }));
    }
    return necessityList.map((item, idx) => {
      const meta = NECESSITY_META[item.necessity] || {
        label: item.necessity,
        color: getCategoryColor(idx),
      };
      return {
        key: item.necessity,
        label: meta.label,
        value: parseNullableNumber(item.amount) ?? 0,
        percentage: Number.isFinite(item.percentage) ? item.percentage : 0,
        displayValue: `${item.amount} ${displayCurrency}`,
        subtitle: `(${item.count} ${item.count === 1 ? "txn" : "txns"})`,
        color: meta.color,
      };
    });
  }, [activeTab, tagList, necessityList, displayCurrency]);

  const tableFallback = (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs" aria-label="Spending Breakdown Table">
        <thead>
          <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] uppercase text-[10px]">
            <th scope="col" className="py-2.5 px-3 font-semibold">
              {activeTab === "tags" ? "Tag" : "Necessity"}
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right">Share</th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {activeItems.map((item) => (
            <tr key={item.key} className="hover:bg-[var(--surface-raised)]">
              <td className="py-2 px-3 font-medium text-[var(--text)]">
                {item.label} <span className="text-[var(--text-faint)]">{item.subtitle}</span>
              </td>
              <td className="py-2 px-3 font-tabular text-right text-[var(--text-muted)]">
                {(Number.isFinite(item.percentage) ? item.percentage : 0).toFixed(1)}%
              </td>
              <td className="py-2 px-3 font-tabular text-right font-semibold text-[var(--text)]">
                {item.displayValue}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div data-testid="spending-by-tag-card">
      <ChartCard
        title="Spending Intelligence"
        subtitle={`Total expenses: ${totalExpense} ${displayCurrency}`}
        icon={<PieChart className="w-4 h-4" />}
        isLoading={isLoading && !data}
        error={isError ? "Failed to load spending breakdown." : null}
        onRetry={() => void refetch()}
        isEmpty={activeItems.length === 0}
        emptyTitle={
          activeTab === "tags"
            ? "No tagged expenses found in this period"
            : "No classified expenses recorded in this period"
        }
        emptyDescription="Add tags or necessity classifications when recording expenses to analyze spending habits."
        tableView={tableFallback}
        controls={
          <SegmentedControl
            ariaLabel="Spending breakdown dimension"
            options={TAB_OPTIONS}
            value={activeTab}
            onChange={(val) => {
              setActiveTab(val);
              setHighlightedKey(null);
            }}
            size="xs"
          />
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
          <div className="flex justify-center">
            <FinancialDonutChart
              items={activeItems}
              centerTitle="Total"
              centerValue={totalExpense}
              centerSubtext={displayCurrency}
              highlightedKey={highlightedKey}
              onHighlightKey={setHighlightedKey}
              ariaLabel="Spending Concentration Donut"
            />
          </div>

          <RankedHorizontalBarChart
            items={activeItems}
            highlightedKey={highlightedKey}
            onHoverItem={setHighlightedKey}
          />
        </div>
      </ChartCard>
    </div>
  );
};
