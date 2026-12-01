import { useId } from "react";

import {
  formatTotal,
  isOffsetPagination,
  type AnyPaginated,
} from "@/shared/api/pagination";
import { CursorPagination } from "@/shared/components/Pagination/CursorPagination";
import { Pagination } from "@/shared/components/Pagination/Pagination";
import { Table } from "@/shared/components/Table/Table";
import { useTableUrlState } from "@/shared/components/Table/useTableUrlState";
import {
  DEFAULT_NOTE_PAGE_SIZE,
  DEFAULT_NOTE_SORT,
  NOTE_FILTER_KEYS,
  NOTE_PAGE_SIZES,
} from "@/features/notes/helpers/notesQuery";
import type { Note } from "@/features/notes/types";
import { columns } from "./columns";
import styles from "./NotesTable.module.scss";

type NotesTableProps = {
  /** The page of notes for the current URL: by page number or by cursor. */
  notes: AnyPaginated<Note>;
};

const formatCount = (count: number) => count.toLocaleString("en-US");

const notesWord = (count: number) => (count === 1 ? "note" : "notes");

/**
 * "Showing 21–40 of 45 notes", "… of 1,000+ notes" when the server stopped
 * counting, "No notes found", "1 note". A page reached by cursor has no
 * position or total: "Showing 20 more notes".
 */
const summary = ({ items, pagination }: AnyPaginated<Note>) => {
  if (!isOffsetPagination(pagination)) {
    return items.length === 0
      ? "No more notes"
      : `Showing ${formatCount(items.length)} more ${notesWord(items.length)}`;
  }

  const { page, pageSize, totalItems, totalItemsCapped } = pagination;

  if (totalItems === 0) return "No notes found";
  if (totalItems <= pageSize && page === 1 && !totalItemsCapped) {
    return `${formatCount(totalItems)} ${notesWord(totalItems)}`;
  }
  if (items.length === 0) return `No notes on page ${page}`;

  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;
  return `Showing ${formatCount(first)}–${formatCount(last)} of ${formatTotal(pagination)} notes`;
};

/**
 * Notes one page at a time; filters, sorting and page live in the URL.
 * Page links reach as far as the server counts (1,000 notes); Next goes on
 * from there by cursor.
 */
export const NotesTable = ({ notes }: NotesTableProps) => {
  const pageSizeId = useId();
  const {
    filters,
    onFilterChange,
    sort,
    onSortChange,
    pageSize,
    setPageSize,
    hrefForPage,
    hrefForCursor,
  } = useTableUrlState({
    filterKeys: NOTE_FILTER_KEYS,
    defaultSort: DEFAULT_NOTE_SORT,
    defaultPageSize: DEFAULT_NOTE_PAGE_SIZE,
  });

  const { items, pagination } = notes;
  const offset = isOffsetPagination(pagination) ? pagination : undefined;
  const nextHref = pagination.nextCursor
    ? hrefForCursor(pagination.nextCursor)
    : undefined;

  return (
    <div className={styles.notesTable}>
      <div className={styles.toolbar}>
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search title or content"
          className={styles.search}
          value={filters.search ?? ""}
          onChange={(event) => onFilterChange("search", event.target.value)}
        />

        {/* Announced when the results change. */}
        <p role="status" className={styles.status}>
          {summary(notes)}
        </p>
      </div>

      <Table
        aria-label="Notes"
        minWidth={640}
        // Unknown on cursor pages and when the server stopped counting.
        rowCount={
          offset && !offset.totalItemsCapped ? offset.totalItems : undefined
        }
      >
        <Table.Header
          columns={columns}
          filters={filters}
          onFilterChange={onFilterChange}
          sort={sort}
          onSortChange={onSortChange}
        />
        <Table.Body
          data={items}
          columns={columns}
          firstRowIndex={offset ? (offset.page - 1) * offset.pageSize : 0}
        />
      </Table>

      <div className={styles.footer}>
        <label htmlFor={pageSizeId} className={styles.pageSize}>
          Rows per page
          <select
            id={pageSizeId}
            value={pageSize}
            onChange={(event) => setPageSize(Number(event.target.value))}
          >
            {NOTE_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        {offset ? (
          <Pagination
            label="Notes pages"
            page={offset.page}
            // A capped total isn't the end: a page typed into the URL
            // past it still counts as a numbered page.
            totalPages={
              offset.totalItemsCapped
                ? Math.max(offset.totalPages, offset.page)
                : offset.totalPages
            }
            hrefForPage={hrefForPage}
            nextHref={offset.totalItemsCapped ? nextHref : undefined}
          />
        ) : (
          <CursorPagination
            label="Notes pages"
            firstHref={hrefForPage(1)}
            nextHref={nextHref ?? null}
          />
        )}
      </div>
    </div>
  );
};
