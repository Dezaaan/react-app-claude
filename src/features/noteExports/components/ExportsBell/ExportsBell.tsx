import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useId, useRef } from "react";
import type { KeyboardEvent } from "react";

import { noteExportsQueries } from "@/features/noteExports/api/noteExportsQueries";
import { ExportItem } from "@/features/noteExports/components/ExportItem/ExportItem";
import {
  exportsPanel,
  useExportsPanel,
} from "@/features/noteExports/helpers/exportsPanel";
import {
  formatBytes,
  isActive,
} from "@/features/noteExports/helpers/exportStatus";
import { systemNotification } from "@/features/noteExports/helpers/systemNotification";
import { useDownloadExport } from "@/features/noteExports/hooks/useDownloadExport";
import { useExportWatcher } from "@/features/noteExports/hooks/useExportWatcher";
import type { NoteExport } from "@/features/noteExports/types";
import { useClickOutside } from "@/navigation/hooks/useClickOutside";
import { useToast } from "@/shared/components/Toast/toastContext";
import { cn } from "@/shared/utils/cn";
import styles from "./ExportsBell.module.scss";

const BellIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

/** "Notifications, 1 export in progress, 1 ready". */
const bellLabel = (running: number, unseen: number) =>
  [
    "Notifications",
    running > 0 && `${running} export${running === 1 ? "" : "s"} in progress`,
    unseen > 0 && `${unseen} ready`,
  ]
    .filter(Boolean)
    .join(", ");

/**
 * The bell in the header. Its panel shows each export's progress, then a
 * Download button. When an export finishes the user is told with a toast
 * (and a system notification if the tab is in the background), and the
 * bell shows a badge until the panel is opened.
 */
export const ExportsBell = () => {
  const panelId = useId();
  const { isOpen, unseen } = useExportsPanel();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const toast = useToast();
  const download = useDownloadExport();
  const { data: exports } = useQuery(noteExportsQueries.list());

  const announce = useCallback(
    (noteExport: NoteExport) => {
      if (noteExport.status === "completed") {
        const size =
          noteExport.fileSize === null
            ? ""
            : ` · ${formatBytes(noteExport.fileSize)}`;
        const description = `${noteExport.fileName}${size}`;

        exportsPanel.markFinished(noteExport.id);
        toast.show({
          tone: "success",
          title: "Your notes export is ready",
          description,
          action: {
            label: "Download",
            onClick: () => download.mutate(noteExport),
          },
        });
        systemNotification.show("Your notes export is ready", description);
      } else {
        toast.show({
          tone: "error",
          title: "Your notes export failed",
          description: "Please export again.",
        });
        systemNotification.show(
          "Your notes export failed",
          "Please export again.",
        );
      }
    },
    [download, toast],
  );

  useExportWatcher(exports, announce);

  // The panel's state is shared; start the next mount (after logging out
  // and in, or the next test) closed and without a badge.
  useEffect(() => () => exportsPanel.reset(), []);

  useClickOutside(containerRef, exportsPanel.close, isOpen);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && isOpen) {
      exportsPanel.close();
      triggerRef.current?.focus();
    }
  };

  const running = exports?.filter(isActive).length ?? 0;
  const badge = running + unseen.length;

  return (
    <div
      className={styles.container}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className={cn(styles.trigger, isOpen && styles.open)}
        aria-label={bellLabel(running, unseen.length)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={exportsPanel.toggle}
      >
        <BellIcon />
        {badge > 0 && (
          <span
            className={cn(styles.badge, running > 0 && styles.busy)}
            aria-hidden="true"
          >
            {badge}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-label="Exports"
          className={styles.panel}
        >
          <h2 className={styles.heading}>Exports</h2>

          {exports && exports.length > 0 ? (
            <ul className={styles.list}>
              {exports.map((noteExport) => (
                <li key={noteExport.id}>
                  <ExportItem
                    noteExport={noteExport}
                    onDownload={download.mutate}
                    isDownloading={
                      download.isPending &&
                      download.variables.id === noteExport.id
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>
              No exports yet. Export your notes from the Notes page.
            </p>
          )}

          <p className={styles.hint}>Files are kept for 24 hours.</p>
        </div>
      )}
    </div>
  );
};
