import { httpClient } from "@/shared/api/httpClient";
import type {
  DownloadLink,
  ExportFormat,
  NoteExport,
} from "@/features/noteExports/types";

type RequestConfig = { signal?: AbortSignal };

export const noteExportsApi = {
  /** Queues an export; 409 EXPORT_IN_PROGRESS while another one runs. */
  start: (format: ExportFormat) =>
    httpClient.post<NoteExport>("/notes/exports", { format }),

  /** Exports in progress and recent ones, newest first. */
  list: ({ signal }: RequestConfig = {}) =>
    httpClient.get<{ items: NoteExport[] }>("/notes/exports", { signal }),

  /** 409 EXPORT_NOT_READY until it completes, 410 EXPORT_EXPIRED after. */
  createDownloadLink: (id: string) =>
    httpClient.post<DownloadLink>(`/notes/exports/${id}/download-link`),
};
