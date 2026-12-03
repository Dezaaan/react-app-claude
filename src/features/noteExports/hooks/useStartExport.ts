import { useMutation, useQueryClient } from "@tanstack/react-query";

import { noteExportsApi } from "@/features/noteExports/api/noteExportsApi";
import { noteExportsKeys } from "@/features/noteExports/api/noteExportsQueries";
import { exportsPanel } from "@/features/noteExports/helpers/exportsPanel";
import { systemNotification } from "@/features/noteExports/helpers/systemNotification";
import type { ExportFormat, NoteExport } from "@/features/noteExports/types";
import { useToast } from "@/shared/components/Toast/toastContext";
import { apiErrorCode } from "@/shared/errors/apiErrorCode";
import { normalizeError } from "@/shared/errors/normalizeError";

const errorMessage = (error: unknown) =>
  apiErrorCode(error) === "EXPORT_IN_PROGRESS"
    ? "An export is already running. You can follow it under the bell icon."
    : normalizeError(error).userMessage;

/**
 * Starts an export and opens the panel under the bell, where its progress
 * shows. The new export goes into the cache at once, which starts polling.
 */
export const useStartExport = () => {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (format: ExportFormat) => {
      // From the click, so the browser lets the request through.
      systemNotification.requestPermission();
      return noteExportsApi.start(format);
    },
    onSuccess: (created) => {
      queryClient.setQueryData<NoteExport[]>(
        noteExportsKeys.list(),
        (current = []) => [
          created,
          ...current.filter(({ id }) => id !== created.id),
        ],
      );
      exportsPanel.open();
    },
    onError: (error) => {
      toast.show({
        tone: "error",
        title: "Couldn't start the export",
        description: errorMessage(error),
      });
      // Shows the export that is already running.
      void queryClient.invalidateQueries({ queryKey: noteExportsKeys.list() });
    },
  });
};
