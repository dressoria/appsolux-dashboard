import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ShortcutEntry } from "@/lib/core/home-preferences";
import { BlobFill } from "@/components/ui/blob-fill";
import { HOME_ICON_MAP } from "./home-icons";
import blobStyles from "@/components/ui/animated-controls.module.css";
import styles from "./home.module.css";

export function HomeQuickActions({ shortcuts }: {
  shortcuts: ShortcutEntry[];
}) {
  return (
    <section aria-label="Accesos directos" className={styles.quickActions}>
      <div className={styles.shortcutGrid}>
        {shortcuts.map(({ key, title, description, icon, href }) => {
          const GlyphIcon = HOME_ICON_MAP[icon];
          return (
            <Link key={key} href={href} className={`${styles.shortcut} ${blobStyles.blobHost}`}>
              <BlobFill />
              <span className={styles.shortcutBody}>
                <span className={styles.shortcutIcon}>
                  {GlyphIcon ? <GlyphIcon size={36} aria-hidden="true" /> : null}
                </span>
                <span className={styles.shortcutText}>
                  <span className={styles.shortcutTitle}>{title}</span>
                  <span className={styles.shortcutDescription}>{description}</span>
                </span>
              </span>
              <span className={styles.shortcutArrow}><ArrowUpRight size={16} aria-hidden="true" /></span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
