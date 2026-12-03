import { useMutation, useQueryClient } from "@tanstack/react-query";

import { noteExportsApi } from "@/features/noteExports/api/noteExportsApi";
import { noteExportsKeys } from "@/features/noteExports/api/noteExportsQueries";
import { browserDownload } from "@/features/noteExports/helpers/browserDownload";
import type { NoteExport } from "@/features/noteExports/types";
import { useToast } from "@/shared/components/Toast/toastContext";
import { apiErrorCode } from "@/shared/errors/apiErrorCode";
import { normalizeError } from "@/shared/errors/normalizeError";
import { resolveApiUrl } from "@/shared/api/httpClient";

/**
 * Asks for a fresh download link (they last minutes) and lets the browser
 * download the file from it.
 */
export const useDownloadExport = () => {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (noteExport: NoteExport) =>
      noteExportsApi.createDownloadLink(noteExport.id),
    onSuccess: ({ url }) => {
      browserDownload.start(resolveApiUrl(url));
    },
    onError: (error) => {
      const expired = apiErrorCode(error) === "EXPORT_EXPIRED";

      toast.show({
        tone: "error",
        title: "Couldn't download the export",
        description: expired
          ? "This export has expired. Please export again."
          : normalizeError(error).userMessage,
      });

      if (expired) {
        void queryClient.invalidateQueries({
          queryKey: noteExportsKeys.list(),
        });
      }
    },
  });
};
