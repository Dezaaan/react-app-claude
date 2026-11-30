import { httpClient } from "@/shared/api/httpClient";
import type { AnyPaginated } from "@/shared/api/pagination";
import type { Note, NotesQuery } from "@/features/notes/types";

type RequestConfig = { signal?: AbortSignal };

export const notesApi = {
  /**
   * One page of the user's notes: by page number (with a total), or after
   * a `cursor` (without one).
   */
  getNotes: (query: NotesQuery = {}, { signal }: RequestConfig = {}) =>
    httpClient.get<AnyPaginated<Note>>("/notes", { query, signal }),
};
