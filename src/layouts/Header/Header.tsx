import styles from "./Header.module.scss";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { ExportsBell } from "@/features/noteExports/components/ExportsBell/ExportsBell";
import { Navigation } from "@/navigation";

export const Header = () => {
  const { hasPermission } = useAuth();

  return (
    <header className={styles.header}>
      <div className={styles.container}>
        <Navigation>
          <Navigation.Links />
          <div className={styles.actions}>
            {/* Exporting is reading notes, so it needs notes.view. */}
            {hasPermission("notes.view") && <ExportsBell />}
            <Navigation.Menu />
          </div>
        </Navigation>
      </div>
    </header>
  );
};
