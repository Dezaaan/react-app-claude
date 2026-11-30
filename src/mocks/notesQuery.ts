import type { Paginated } from "@/shared/api/pagination";
import {
  MAX_PAGE_SIZE,
  type CursorPagination,
  type OffsetPagination,
  type UncountedPagination,
} from "@/shared/api/pagination";
import type { Note, NoteSortField } from "@/features/notes/types";

/**
 * GET /notes as the backend implements it (notes.schema.ts, notes.cursor.ts
 * and the Postgres repository): validated query, case-insensitive
 * "contains" search, sorting with ties broken by id, then one page, by
 * number or after a cursor. Page-number answers count up to
 * MAX_COUNTED_NOTES, except with search or title, which aren't counted.
 */

/** The backend stops counting here; totals above it are "1,000+". */
export const MAX_COUNTED_NOTES = 1_000;

const SORT_FIELDS: NoteSortField[] = ["createdAt", "updatedAt", "title"];

type FieldErrors = Record<string, string[]>;

export type NotesQueryResult =
  | {
      ok: true;
      page: Paginated<
        Note,
        OffsetPagination | UncountedPagination | CursorPagination
      >;
    }
  | {
      ok: false;
      code: "VALIDATION_ERROR" | "INVALID_CURSOR" | "CURSOR_MISMATCH";
      message: string;
      fieldErrors?: FieldErrors;
      formErrors?: string[];
    };

/** What a cursor holds: the page's sort and filters, and its last note. */
type NotesCursor = {
  sortBy: NoteSortField;
  sortOrder: "asc" | "desc";
  search?: string;
  title?: string;
  value: string;
  id: string;
};

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const fromBase64Url = (text: string) => {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return new TextDecoder().decode(
    Uint8Array.from(binary, (char) => char.charCodeAt(0)),
  );
};

export const encodeNotesCursor = (cursor: NotesCursor) =>
  toBase64Url(JSON.stringify(cursor));

const decodeNotesCursor = (text: string): NotesCursor | null => {
  try {
    const value: unknown = JSON.parse(fromBase64Url(text));
    if (typeof value !== "object" || value === null) return null;

    const cursor = value as Partial<NotesCursor>;
    const valid =
      SORT_FIELDS.includes(cursor.sortBy as NoteSortField) &&
      (cursor.sortOrder === "asc" || cursor.sortOrder === "desc") &&
      typeof cursor.value === "string" &&
      typeof cursor.id === "string" &&
      (cursor.sortBy === "title" || !Number.isNaN(Date.parse(cursor.value)));

    return valid ? (cursor as NotesCursor) : null;
  } catch {
    return null;
  }
};

const positiveInt = (
  value: string | null,
  fallback: number,
  name: string,
  errors: FieldErrors,
  max?: number,
) => {
  if (value === null) return fallback;

  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    errors[name] = ["Too small: expected number to be >0"];
  } else if (max !== undefined && number > max) {
    errors[name] = [`Too big: expected number to be <=${max}`];
  }
  return number;
};

const trimmed = (value: string | null) => value?.trim() || undefined;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const queryNotes = (
  notes: Note[],
  params: URLSearchParams,
): NotesQueryResult => {
  const errors: FieldErrors = {};
  const pageParam = params.get("page");
  const cursorParam = params.get("cursor");
  const page = positiveInt(pageParam, 1, "page", errors);
  const pageSize = positiveInt(
    params.get("pageSize"),
    20,
    "pageSize",
    errors,
    MAX_PAGE_SIZE,
  );
  const sortByParam = params.get("sortBy");
  const sortOrderParam = params.get("sortOrder");

  if (sortByParam !== null && !SORT_FIELDS.includes(sortByParam as never)) {
    errors.sortBy = ["Invalid option"];
  }
  if (
    sortOrderParam !== null &&
    sortOrderParam !== "asc" &&
    sortOrderParam !== "desc"
  ) {
    errors.sortOrder = ["Invalid option"];
  }

  const formErrors =
    pageParam !== null && cursorParam !== null
      ? ["Use either page or cursor, not both"]
      : [];

  if (Object.keys(errors).length > 0 || formErrors.length > 0) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Invalid request data",
      fieldErrors: errors,
      formErrors,
    };
  }

  const requested = {
    sortBy: (sortByParam ?? undefined) as NoteSortField | undefined,
    sortOrder: (sortOrderParam ?? undefined) as "asc" | "desc" | undefined,
    search: trimmed(params.get("search")),
    title: trimmed(params.get("title")),
  };

  let cursor: NotesCursor | null = null;
  if (cursorParam !== null) {
    cursor = decodeNotesCursor(cursorParam);
    if (!cursor) {
      return {
        ok: false,
        code: "INVALID_CURSOR",
        message: "The cursor is not valid",
      };
    }

    // Sort and filters may be repeated next to the cursor, but not changed.
    const conflicts = (Object.keys(requested) as (keyof typeof requested)[])
      .filter((key) => requested[key] !== undefined)
      .some((key) => requested[key] !== cursor?.[key]);
    if (conflicts) {
      return {
        ok: false,
        code: "CURSOR_MISMATCH",
        message:
          "The cursor belongs to a different sort or search; start again without it",
      };
    }
  }

  const sortBy = cursor?.sortBy ?? requested.sortBy ?? "createdAt";
  const sortOrder = cursor?.sortOrder ?? requested.sortOrder ?? "desc";
  const search = cursor ? cursor.search : requested.search;
  const title = cursor ? cursor.title : requested.title;

  const lowerSearch = search?.toLowerCase();
  const lowerTitle = title?.toLowerCase();
  const matching = notes.filter(
    (note) =>
      (!lowerSearch ||
        note.title.toLowerCase().includes(lowerSearch) ||
        note.content.toLowerCase().includes(lowerSearch)) &&
      (!lowerTitle || note.title.toLowerCase().includes(lowerTitle)),
  );

  const direction = sortOrder === "asc" ? 1 : -1;
  const compare = (a: { value: string; id: string }, b: typeof a) =>
    direction *
    ((sortBy === "title"
      ? a.value.localeCompare(b.value)
      : compareText(a.value, b.value)) || compareText(a.id, b.id));
  const keyOf = (note: Note) => ({ value: note[sortBy], id: note.id });

  const sorted = matching.toSorted((a, b) => compare(keyOf(a), keyOf(b)));

  const start = cursor
    ? (() => {
        const index = sorted.findIndex(
          (note) => compare(keyOf(note), cursor) > 0,
        );
        return index === -1 ? sorted.length : index;
      })()
    : (page - 1) * pageSize;
  const items = sorted.slice(start, start + pageSize);
  const last = items.at(-1);

  const nextCursor =
    last && start + pageSize < sorted.length
      ? encodeNotesCursor({
          sortBy,
          sortOrder,
          ...(search && { search }),
          ...(title && { title }),
          value: last[sortBy],
          id: last.id,
        })
      : null;

  if (cursor) {
    return { ok: true, page: { items, pagination: { pageSize, nextCursor } } };
  }

  // Search and title results aren't counted.
  if (search || title) {
    return {
      ok: true,
      page: { items, pagination: { page, pageSize, nextCursor } },
    };
  }

  const totalItems = Math.min(sorted.length, MAX_COUNTED_NOTES);

  return {
    ok: true,
    page: {
      items,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
        totalItemsCapped: sorted.length > MAX_COUNTED_NOTES,
        nextCursor,
      },
    },
  };
};
