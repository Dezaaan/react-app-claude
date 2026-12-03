import type { ExportFormat, NoteExport } from "@/features/noteExports/types";
import { NOTES_COUNT } from "./data";

/**
 * The mock backend's exports. Like the real worker, each export moves on by
 * itself: every time the list is read, a queued export starts, a running
 * one gets halfway, then finishes. With the app polling every 2 seconds,
 * an export is ready about four seconds after it starts.
 */
let exports: NoteExport[] = [];
let outcome: "completed" | "failed" = "completed";
let nextId = 0;

const today = () => new Date().toISOString().slice(0, 10);

const advance = (item: NoteExport): NoteExport => {
  switch (item.status) {
    case "queued":
      return { ...item, status: "running", totalNotes: NOTES_COUNT };
    case "running":
      if (item.exportedNotes < NOTES_COUNT / 2) {
        return { ...item, exportedNotes: NOTES_COUNT / 2 };
      }
      return outcome === "failed"
        ? { ...item, status: "failed" }
        : {
            ...item,
            status: "completed",
            exportedNotes: NOTES_COUNT,
            fileSize: 412_345,
            completedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          };
    default:
      return item;
  }
};

export const mockExports = {
  /** Null when one is already in progress (the API's 409). */
  start: (format: ExportFormat): NoteExport | null => {
    if (
      exports.some(({ status }) => status === "queued" || status === "running")
    ) {
      return null;
    }

    nextId += 1;
    const created: NoteExport = {
      id: `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`,
      format,
      status: "queued",
      totalNotes: null,
      exportedNotes: 0,
      fileName: `notes-${today()}.${format}`,
      fileSize: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
      expiresAt: null,
    };
    exports = [created, ...exports];
    return created;
  },

  /** Newest first; exports in progress move on one step. */
  list: () => {
    exports = exports.map(advance);
    return exports;
  },

  find: (id: string) => exports.find((item) => item.id === id),

  /** Whether exports from now on finish or fail. */
  setOutcome: (value: "completed" | "failed") => {
    outcome = value;
  },

  /** For tests: no exports, and they finish. */
  reset: () => {
    exports = [];
    outcome = "completed";
  },
};
