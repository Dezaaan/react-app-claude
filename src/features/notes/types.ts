import type { SortOrder } from "@/shared/components/Table/types";

export type { SortOrder };

export type Note = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type NoteSortField = "createdAt" | "updatedAt" | "title";

/** GET /notes query. Every field is optional; the backend has defaults. */
export type NotesQuery = {
  /** 1-based, default 1. Not sent together with `cursor`. */
  page?: number;
  /**
   * `nextCursor` from an earlier page: continues right after it, with that
   * page's sort and filters (the backend answers CURSOR_MISMATCH when other
   * ones are sent). The answer has no page number or total.
   */
  cursor?: string;
  /** Default 20, at most MAX_PAGE_SIZE (100). */
  pageSize?: number;
  /** Matches title or content, case-insensitive. */
  search?: string;
  /** Matches the title, case-insensitive. */
  title?: string;
  /** Default "createdAt". */
  sortBy?: NoteSortField;
  /** Default "desc". */
  sortOrder?: SortOrder;
};
