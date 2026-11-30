/**
 * Pagination of a page asked for by number (`?page=N`, or no page and no
 * cursor). Only this kind has a total.
 */
export type OffsetPagination = {
  /** 1-based. */
  page: number;
  pageSize: number;
  /**
   * The backend stops counting at a limit (1,000 notes), so a large total
   * is only "at least this many": see `totalItemsCapped`.
   */
  totalItems: number;
  totalPages: number;
  /** True when there are more items than `totalItems` says: show "1,000+". */
  totalItemsCapped: boolean;
  /** Continues right after this page; null on the last page. */
  nextCursor: string | null;
};

/**
 * Pagination of a page asked for with `?cursor=…`. The backend skips the
 * count, so there's no page number or total: only the way on.
 */
export type CursorPagination = {
  pageSize: number;
  /** Null on the last page. */
  nextCursor: string | null;
};

/** One page of a list, as the backend returns it. */
export type Paginated<T, P = OffsetPagination> = {
  items: T[];
  pagination: P;
};

/** A page that may have come from either kind of request. */
export type AnyPaginated<T> = Paginated<T, OffsetPagination | CursorPagination>;

export const isOffsetPagination = (
  pagination: OffsetPagination | CursorPagination,
): pagination is OffsetPagination => "page" in pagination;

/** "1,000", or "1,000+" when the backend stopped counting. */
export const formatTotal = ({
  totalItems,
  totalItemsCapped,
}: Pick<OffsetPagination, "totalItems" | "totalItemsCapped">) =>
  `${totalItems.toLocaleString("en-US")}${totalItemsCapped ? "+" : ""}`;

/** The backend's largest allowed `pageSize`. */
export const MAX_PAGE_SIZE = 100;
