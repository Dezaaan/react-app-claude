import type { NoteExport } from "@/features/noteExports/types";

export const FORMAT_LABELS = {
  csv: "CSV",
  json: "JSON",
} as const satisfies Record<NoteExport["format"], string>;

/** Queued or running: the backend is still working on it. */
export const isActive = ({ status }: Pick<NoteExport, "status">) =>
  status === "queued" || status === "running";

/**
 * 0–100, or undefined while the total isn't known yet. Notes added during
 * the export can push the count past the total, so it's capped at 100.
 */
export const progressPercent = ({
  status,
  totalNotes,
  exportedNotes,
}: NoteExport): number | undefined => {
  if (status === "completed") return 100;
  if (totalNotes === null) return undefined;
  if (totalNotes === 0) return 100;
  return Math.min(100, Math.floor((exportedNotes / totalNotes) * 100));
};

const count = (value: number) => value.toLocaleString("en-US");

/** "1.2 MB", "340 KB", "900 B". */
export const formatBytes = (bytes: number) => {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1_000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
};

/**
 * One line for the user: "Waiting to start…", "12,000 of 58,941 notes ·
 * 20%", "Ready · 19.4 MB", "Failed".
 */
export const statusText = (noteExport: NoteExport) => {
  const { status, totalNotes, exportedNotes, fileSize } = noteExport;

  switch (status) {
    case "queued":
      return "Waiting to start…";
    case "running":
      return totalNotes === null
        ? "Starting…"
        : `${count(exportedNotes)} of ${count(totalNotes)} notes · ${progressPercent(noteExport)}%`;
    case "completed":
      return fileSize === null ? "Ready" : `Ready · ${formatBytes(fileSize)}`;
    case "failed":
      return "Failed. Please export again.";
  }
};
