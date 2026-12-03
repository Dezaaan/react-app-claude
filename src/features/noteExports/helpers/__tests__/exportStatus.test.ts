import { describe, expect, it } from "vitest";

import {
  formatBytes,
  isActive,
  progressPercent,
  statusText,
} from "@/features/noteExports/helpers/exportStatus";
import type { NoteExport } from "@/features/noteExports/types";

const noteExport = (overrides: Partial<NoteExport> = {}): NoteExport => ({
  id: "1",
  format: "csv",
  status: "running",
  totalNotes: 58_941,
  exportedNotes: 12_000,
  fileName: "notes-2026-12-02.csv",
  fileSize: null,
  createdAt: "2026-12-02T12:00:00.000Z",
  completedAt: null,
  expiresAt: null,
  ...overrides,
});

describe("export status", () => {
  it("knows which exports are still being worked on", () => {
    expect(isActive({ status: "queued" })).toBe(true);
    expect(isActive({ status: "running" })).toBe(true);
    expect(isActive({ status: "completed" })).toBe(false);
    expect(isActive({ status: "failed" })).toBe(false);
  });

  it("works out the progress, capped at 100", () => {
    expect(progressPercent(noteExport())).toBe(20);
    expect(progressPercent(noteExport({ totalNotes: null }))).toBeUndefined();
    expect(
      progressPercent(noteExport({ totalNotes: 0, exportedNotes: 0 })),
    ).toBe(100);
    // Notes added while it ran.
    expect(
      progressPercent(noteExport({ totalNotes: 10, exportedNotes: 12 })),
    ).toBe(100);
    expect(progressPercent(noteExport({ status: "completed" }))).toBe(100);
  });

  it("describes each status in one line", () => {
    expect(statusText(noteExport({ status: "queued" }))).toBe(
      "Waiting to start…",
    );
    expect(statusText(noteExport({ totalNotes: null }))).toBe("Starting…");
    expect(statusText(noteExport())).toBe("12,000 of 58,941 notes · 20%");
    expect(
      statusText(noteExport({ status: "completed", fileSize: 19_400_000 })),
    ).toBe("Ready · 19.4 MB");
    expect(statusText(noteExport({ status: "failed" }))).toBe(
      "Failed. Please export again.",
    );
  });

  it("formats file sizes", () => {
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(340_400)).toBe("340 KB");
    expect(formatBytes(19_400_000)).toBe("19.4 MB");
  });
});
