import {
  infiniteQueryOptions,
  queryOptions,
  type InfiniteData,
} from "@tanstack/react-query";

import { notesApi } from "@/features/notes/api/notesApi";
import {
  isCountedPagination,
  type AnyPaginated,
} from "@/shared/api/pagination";
import type { Note, NotesQuery } from "@/features/notes/types";

/**
 * Cache keys for notes, from broad to narrow. Invalidating a broader key
 * also covers the narrower ones: after a note changes,
 * `invalidateQueries({ queryKey: notesKeys.all })` refetches every list.
 */
export const notesKeys = {
  all: ["notes"] as const,
  lists: () => [...notesKeys.all, "list"] as const,
  list: (query: NotesQuery) => [...notesKeys.lists(), query] as const,
  /** The scrolling list on Home: every page loaded so far, in one entry. */
  infinite: (pageSize: number) =>
    [...notesKeys.all, "infinite", { pageSize }] as const,
};

/** Home loads this many notes at a time while scrolling. */
export const HOME_NOTES_PAGE_SIZE = 20;

/**
 * The loaded pages as one list. Only the first page (asked for without a
 * cursor) has the total, which is "at least" when the backend stopped
 * counting. Cursor pages don't shift when notes are added, but a note is
 * shown only once anyway.
 */
const flattenPages = ({
  pages,
}: InfiniteData<AnyPaginated<Note>, string | undefined>) => {
  const seen = new Set<string>();
  const items = pages
    .flatMap((page) => page.items)
    .filter((note) => !seen.has(note.id) && seen.add(note.id));
  const first = pages[0]?.pagination;
  const counted = first && isCountedPagination(first) ? first : undefined;

  return {
    items,
    totalItems: counted?.totalItems ?? items.length,
    totalItemsCapped: counted?.totalItemsCapped ?? false,
  };
};

/**
 * What to fetch for each key. Loaders and components use the same
 * definition, so they share one cache entry:
 * `queryClient.ensureQueryData(notesQueries.list(query))` in a loader,
 * `useQuery(notesQueries.list(query))` in a component.
 */
export const notesQueries = {
  /**
   * One page of notes; `query` is part of the key, so each page is cached
   * on its own. With `cursor` in the query, the page has no total.
   */
  list: (query: NotesQuery = {}) =>
    queryOptions({
      queryKey: notesKeys.list(query),
      queryFn: ({ signal }) => notesApi.getNotes(query, { signal }),
    }),

  /**
   * All notes, newest first, one page at a time: `fetchNextPage()` adds
   * the next page. The first page is asked for by number, for the total;
   * the rest follow `nextCursor`, which costs the same however far the user
   * scrolls. The data is `{ items, totalItems, totalItemsCapped }`.
   */
  infinite: (pageSize = HOME_NOTES_PAGE_SIZE) =>
    infiniteQueryOptions({
      queryKey: notesKeys.infinite(pageSize),
      queryFn: ({ pageParam, signal }) =>
        notesApi.getNotes(
          pageParam ? { cursor: pageParam, pageSize } : { pageSize },
          { signal },
        ),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: ({ pagination }) => pagination.nextCursor ?? undefined,
      select: flattenPages,
    }),
};
