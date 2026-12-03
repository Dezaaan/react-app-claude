import { queryOptions } from "@tanstack/react-query";

import { noteExportsApi } from "@/features/noteExports/api/noteExportsApi";
import { isActive } from "@/features/noteExports/helpers/exportStatus";

export const noteExportsKeys = {
  all: ["noteExports"] as const,
  list: () => [...noteExportsKeys.all, "list"] as const,
};

/**
 * How often progress is asked for while an export runs. Every 2 s uses 30
 * of the API's 100 requests a minute per IP, leaving the rest for the user.
 * An object so tests can poll faster.
 */
export const exportPolling = { intervalMs: 2_000 };

export const noteExportsQueries = {
  /**
   * The user's exports. Polled while one is queued or running, also when
   * the tab is in the background, so the user hears when it's ready; once
   * none is, polling stops.
   */
  list: () =>
    queryOptions({
      queryKey: noteExportsKeys.list(),
      queryFn: async ({ signal }) =>
        (await noteExportsApi.list({ signal })).items,
      refetchInterval: (query) =>
        query.state.data?.some(isActive) ? exportPolling.intervalMs : false,
      refetchIntervalInBackground: true,
    }),
};
