export type ExportFormat = "csv" | "json";

/**
 * queued -> running -> completed, or failed after the backend's last retry.
 */
export type ExportStatus = "queued" | "running" | "completed" | "failed";

/** An export as the backend returns it. Runs in the background. */
export type NoteExport = {
  id: string;
  format: ExportFormat;
  status: ExportStatus;
  /** Known once the backend starts working on it. */
  totalNotes: number | null;
  exportedNotes: number;
  /** e.g. "notes-2026-12-02.csv" */
  fileName: string;
  /** Bytes, once completed. */
  fileSize: number | null;
  createdAt: string;
  completedAt: string | null;
  /** When the file is deleted (a day after it finished). */
  expiresAt: string | null;
};

/** A short-lived link that downloads the file without an access token. */
export type DownloadLink = {
  url: string;
  expiresAt: string;
};
