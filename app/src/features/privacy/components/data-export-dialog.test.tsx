import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DataExportDialog } from "./data-export-dialog";
import * as privacyApi from "../api/privacy-api";

describe("DataExportDialog", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports all 4 desktop formats (csv, xlsx, pdf, json) and writes via IPC", async () => {
    const createExportSpy = vi.spyOn(privacyApi, "createExport").mockResolvedValue({
      id: "job-123",
      scope: "all",
      format: "xlsx",
      status: "completed",
      file_path: "xakufinance-all.xlsx",
      file_size_bytes: 8192,
      completed_at: "2026-12-07T00:00:00Z",
      created_at: "2026-12-07T00:00:00Z",
    });

    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(<DataExportDialog isOpen={true} onClose={onClose} onSuccess={onSuccess} />);

    expect(screen.getByText("Export Workspace Data")).toBeInTheDocument();
    expect(screen.getByText("CSV")).toBeInTheDocument();
    expect(screen.getByText("Excel (.xlsx)")).toBeInTheDocument();
    expect(screen.getByText("PDF Report")).toBeInTheDocument();
    expect(screen.getByText("JSON")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Excel (.xlsx)"));

    const generateBtn = screen.getByRole("button", { name: "Choose Folder & Export" });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(createExportSpy).toHaveBeenCalledWith({
        scope: "all",
        format: "xlsx",
        destination_path: "xakufinance-all.xlsx",
      });
      expect(screen.getByText("Your export file has been written locally!")).toBeInTheDocument();
      expect(screen.getByText("xakufinance-all.xlsx")).toBeInTheDocument();
    });

    expect(onSuccess).toHaveBeenCalled();
  });
});
