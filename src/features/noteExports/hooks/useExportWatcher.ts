import { useEffect, useRef } from "react";

import { isActive } from "@/features/noteExports/helpers/exportStatus";
import type { ExportStatus, NoteExport } from "@/features/noteExports/types";

/**
 * Calls `onFinished` once for each export that finishes (completed or
 * failed) while the page is open. Exports already finished when the page
 * loaded aren't reported.
 */
export const useExportWatcher = (
  exports: NoteExport[] | undefined,
  onFinished: (noteExport: NoteExport) => void,
) => {
  const previous = useRef<Map<string, ExportStatus> | null>(null);
  const callback = useRef(onFinished);

  useEffect(() => {
    callback.current = onFinished;
  });

  useEffect(() => {
    if (!exports) {
      return;
    }

    const before = previous.current;
    previous.current = new Map(exports.map(({ id, status }) => [id, status]));

    if (!before) {
      return;
    }

    for (const noteExport of exports) {
      const was = before.get(noteExport.id);

      if (was && isActive({ status: was }) && !isActive(noteExport)) {
        callback.current(noteExport);
      }
    }
  }, [exports]);
};
