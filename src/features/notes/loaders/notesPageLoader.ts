import { redirect, type LoaderFunctionArgs } from "react-router-dom";

import { notesQueries } from "@/features/notes/api/notesQueries";
import { notesQueryFromUrl } from "@/features/notes/helpers/notesQuery";
import { AppError } from "@/shared/errors/AppError";
import { TABLE_PARAMS } from "@/shared/components/Table/useTableUrlState";
import { queryClient } from "@/shared/query/queryClient";

/** The backend's answers to a cursor it can't use. */
const CURSOR_ERROR_CODES: readonly unknown[] = [
  "INVALID_CURSOR",
  "CURSOR_MISMATCH",
];

const isCursorError = (error: unknown) =>
  error instanceof AppError &&
  error.status === 400 &&
  typeof error.details === "object" &&
  error.details !== null &&
  CURSOR_ERROR_CODES.includes((error.details as { code?: unknown }).code);

/**
 * Makes sure the page of notes the URL asks for (page or cursor, filters,
 * sorting) is in the cache before the page shows. A page seen in the last
 * 30 s comes from the cache with no request; an older one shows at once
 * and the page refreshes it in the background.
 *
 * A cursor the backend rejects (an old bookmark, an edited URL) leads to
 * the first page with the same filters and sorting instead of an error.
 */
export const notesPageLoader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const query = notesQueryFromUrl(url.searchParams);

  try {
    await queryClient.ensureQueryData(notesQueries.list(query));
  } catch (error) {
    if (query.cursor && isCursorError(error)) {
      url.searchParams.delete(TABLE_PARAMS.cursor);
      throw redirect(`${url.pathname}${url.search}`);
    }
    throw error;
  }

  // The page reads the notes from the cache with this same query.
  return { query };
};
