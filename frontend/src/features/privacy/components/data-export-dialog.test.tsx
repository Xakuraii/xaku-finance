import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DataExportDialog } from "./data-export-dialog";
import * as privacyApi from "../api/privacy-api";

describe("DataExportDialog", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("handles scope selection and export job creation without password reauth", async () => {
    const createExportSpy = vi.spyOn(privacyApi, "createExport").mockResolvedValue({
      id: "job-123",
      scope: "all",
      format: "json",
      status: "completed",
      file_size_bytes: 4096,
      download_url: "/api/v1/exports/job-123/download/",
      download_expires_at: "2026-11-20T00:00:00Z",
      completed_at: "2026-11-19T00:00:00Z",
      created_at: "2026-11-19T00:00:00Z",
    });

    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(<DataExportDialog isOpen={true} onClose={onClose} onSuccess={onSuccess} />);

    expect(screen.getByText("Export Workspace Data")).toBeInTheDocument();
    expect(screen.getByText("Export Scope")).toBeInTheDocument();

    const generateBtn = screen.getByRole("button", { name: "Generate & Download" });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(createExportSpy).toHaveBeenCalledWith({ scope: "all", format: "json" });
      expect(
        screen.getByText("Your export archive has been generated successfully!")
      ).toBeInTheDocument();
      expect(screen.getByText("Download Archive File")).toBeInTheDocument();
    });

    expect(onSuccess).toHaveBeenCalled();
  });
});
