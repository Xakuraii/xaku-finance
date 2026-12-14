import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  Button,
  IconButton,
  PageHeader,
  MetricCard,
  StatusBadge,
  SegmentedControl,
  ProgressIndicator,
  DialogShell,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  TextInput,
} from "./index";

describe("Shared UI Primitives", () => {
  it("renders Button states and IconButton with accessible label", () => {
    const onClick = vi.fn();
    render(
      <div>
        <Button variant="primary" onClick={onClick}>
          Save Entry
        </Button>
        <Button variant="secondary" loading>
          Submitting
        </Button>
        <IconButton aria-label="Edit item">Edit</IconButton>
      </div>
    );

    fireEvent.click(screen.getByRole("button", { name: "Save Entry" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Submitting" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit item" })).toBeInTheDocument();
  });

  it("renders SegmentedControl and updates selection", () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        ariaLabel="Timeframe"
        value="30d"
        onChange={onChange}
        options={[
          { value: "30d", label: "30 Days" },
          { value: "90d", label: "90 Days" },
        ]}
      />
    );

    expect(screen.getByRole("button", { name: "30 Days" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "90 Days" }));
    expect(onChange).toHaveBeenCalledWith("90d");
  });

  it("renders ProgressIndicator with overflow clamped visually while keeping aria-valuenow exact", () => {
    render(<ProgressIndicator value={112.5} max={100} label="Budget utilization" barTestId="pbar" />);
    const bar = screen.getByRole("progressbar", { name: "Budget utilization" });
    expect(bar).toHaveAttribute("aria-valuenow", "112.5");
    expect(screen.getByTestId("pbar")).toHaveStyle({ width: "100%" });
  });

  it("renders PageHeader, MetricCard, StatusBadge, EmptyState, ErrorState, and Field", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <PageHeader title="Accounts" subtitle="Manage balances" actions={<Button>Add</Button>} />
        <MetricCard label="Net Worth" value="$2,500.00" secondaryValue="10,250,000 ៛" tone="positive" />
        <StatusBadge tone="positive" dot>
          On Track
        </StatusBadge>
        <EmptyState title="Nothing yet" description="Create an account." />
        <ErrorState message="Disk locked" onRetry={onRetry} />
        <Field label="Amount" error="Invalid amount">
          {({ id, describedBy, invalid }) => (
            <TextInput id={id} aria-describedby={describedBy} invalid={invalid} />
          )}
        </Field>
      </div>
    );

    expect(screen.getByRole("heading", { name: "Accounts" })).toBeInTheDocument();
    expect(screen.getByText("$2,500.00")).toBeInTheDocument();
    expect(screen.getByText("On Track")).toBeInTheDocument();
    expect(screen.getByText("Invalid amount")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders DialogShell and ConfirmDialog with proper dialog role", () => {
    const onConfirm = vi.fn();
    render(
      <div>
        <DialogShell open onOpenChange={() => {}} title="Inspect">
          Body content
        </DialogShell>
        <ConfirmDialog
          open={false}
          onOpenChange={() => {}}
          title="Delete"
          description="Confirm deletion"
          onConfirm={onConfirm}
        />
      </div>
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Body content");
  });
});
