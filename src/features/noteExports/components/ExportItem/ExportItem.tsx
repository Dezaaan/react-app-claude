import { Button } from "@/shared/components/Button/Button";
import {
  FORMAT_LABELS,
  isActive,
  progressPercent,
  statusText,
} from "@/features/noteExports/helpers/exportStatus";
import type { NoteExport } from "@/features/noteExports/types";
import { cn } from "@/shared/utils/cn";
import styles from "./ExportItem.module.scss";

type ExportItemProps = {
  noteExport: NoteExport;
  onDownload: (noteExport: NoteExport) => void;
  isDownloading?: boolean;
};

/** One export in the panel: its progress while running, then Download. */
export const ExportItem = ({
  noteExport,
  onDownload,
  isDownloading = false,
}: ExportItemProps) => {
  const { status, fileName, format } = noteExport;
  const percent = progressPercent(noteExport);
  const label = `Notes export (${FORMAT_LABELS[format]})`;

  return (
    <article className={styles.item} aria-label={label}>
      <div className={styles.heading}>
        <p className={styles.title}>{label}</p>
        <p className={styles.fileName}>{fileName}</p>
      </div>

      {isActive(noteExport) && (
        // Without a value the bar shows activity without a position.
        <progress
          className={styles.progress}
          aria-label={`${label} progress`}
          max={100}
          value={percent}
        />
      )}

      <div className={styles.footer}>
        <p className={cn(styles.status, status === "failed" && styles.failed)}>
          {statusText(noteExport)}
        </p>

        {status === "completed" && (
          <Button
            size="sm"
            variant="primary"
            aria-label={`Download ${fileName}`}
            aria-busy={isDownloading}
            onClick={() => onDownload(noteExport)}
          >
            Download
          </Button>
        )}
      </div>
    </article>
  );
};
