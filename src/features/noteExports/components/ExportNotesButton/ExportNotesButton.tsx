import { useQuery } from "@tanstack/react-query";
import { useCallback, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { noteExportsQueries } from "@/features/noteExports/api/noteExportsQueries";
import { isActive } from "@/features/noteExports/helpers/exportStatus";
import { useStartExport } from "@/features/noteExports/hooks/useStartExport";
import type { ExportFormat } from "@/features/noteExports/types";
import { useClickOutside } from "@/navigation/hooks/useClickOutside";
import { Button } from "@/shared/components/Button/Button";
import styles from "./ExportNotesButton.module.scss";

const OPTIONS: { format: ExportFormat; label: string; hint: string }[] = [
  { format: "csv", label: "CSV", hint: "Opens in Excel and Sheets" },
  { format: "json", label: "JSON", hint: "For other apps and backups" },
];

/**
 * Starts exporting all of the user's notes, as CSV or JSON. The export runs
 * on the server; its progress shows under the bell in the header.
 */
export const ExportNotesButton = () => {
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const { data: exports } = useQuery(noteExportsQueries.list());
  const start = useStartExport();
  const isRunning = start.isPending || (exports?.some(isActive) ?? false);

  const close = useCallback(() => setIsOpen(false), []);
  useClickOutside(containerRef, close, isOpen);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && isOpen) {
      close();
      triggerRef.current?.focus();
    }
  };

  const choose = (format: ExportFormat) => {
    close();
    start.mutate(format);
  };

  return (
    <div
      className={styles.container}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      <Button
        ref={triggerRef}
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-busy={isRunning}
        // One export at a time; the bell shows the running one.
        disabled={isRunning}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isRunning ? "Exporting…" : "Export notes"}
      </Button>

      {isOpen && (
        <ul id={menuId} className={styles.menu} aria-label="Export format">
          {OPTIONS.map(({ format, label, hint }) => (
            <li key={format}>
              <button
                type="button"
                className={styles.option}
                onClick={() => choose(format)}
              >
                <span className={styles.label}>Export as {label}</span>
                <span className={styles.hint}>{hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
