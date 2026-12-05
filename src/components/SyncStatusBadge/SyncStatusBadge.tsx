import type { HTMLAttributes } from "react";
import { AlertTriangle, Check, CloudOff, RefreshCw, UploadCloud } from "lucide-react";
import { SYNC_STATUS_MESSAGES } from "@/i18n/messages/sync-status";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import type { SyncStatusSource, SyncTone } from "@/offline";
import { useSyncStatus } from "@/offline/use-offline-sync";
import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./SyncStatusBadge.module.css";

const ICONS: Record<SyncTone, typeof Check> = {
    idle: Check,
    syncing: RefreshCw,
    pending: UploadCloud,
    offline: CloudOff,
    error: AlertTriangle,
};

export interface SyncStatusBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
    /**
     * The dominant tone. Required when `sync` is not passed. Ignored when `sync`
     * is passed (the tone is derived from the engine).
     */
    tone?: SyncTone;
    /**
     * An `OfflineSync` engine to observe directly. When set, the badge wires
     * `useSyncStatus` internally, so `tone` and `pending` come from the engine.
     *
     * Typed as {@link SyncStatusSource} — only what the badge reads — rather
     * than `OfflineSync<unknown>`: the engine is invariant in its payload type,
     * so the wider type rejected every `OfflineSync<T>` an app creates (TS2322
     * under `strict`).
     */
    sync?: SyncStatusSource;
    /** Number of queued mutations, appended to the label when `> 0`. */
    pending?: number;
    /** Override the per-tone label text. */
    labels?: Partial<Record<SyncTone, string>>;
    /** Show the pending count next to the label. Default `true`. */
    showPending?: boolean;
    /** Render only the icon (no text). Default `false`. */
    iconOnly?: boolean;
}

type PresentationalProps = Omit<SyncStatusBadgeProps, "sync">;

/**
 * The badge itself: a persistent `role="status"` region.
 *
 * Left as its own live region rather than routed through `useAnnounce`, on purpose.
 * The badge is not a transient message — it is a piece of state that stays on
 * screen, which is exactly what `role="status"` describes, and a reader can go back
 * and re-read it. Announcing it *again* from the shared announcer would read every
 * tone change twice.
 *
 * `iconOnly` used to break that, though: dropping the label left a live region whose
 * content never changed, so a switch to `offline` or `error` was announced as
 * nothing at all. The label is now always rendered — visually hidden when
 * `iconOnly`, since `title` is not content and is not announced on a change.
 */
function PresentationalBadge({
    tone = "idle",
    pending = 0,
    labels,
    showPending = true,
    iconOnly = false,
    className,
    ...props
}: PresentationalProps) {
    const Icon = ICONS[tone];
    const text = useTempestText(SYNC_STATUS_MESSAGES);
    const label = labels?.[tone] ?? text.t(`tempest.sync.${tone}`);
    const showCount = showPending && pending > 0 && (tone === "pending" || tone === "error");
    return (
        <span
            className={cn(styles.badge, styles[tone], className)}
            role="status"
            aria-live="polite"
            title={label}
            {...props}
        >
            <Icon
                className={cn(styles.icon, tone === "syncing" && styles.spin)}
                size={14}
                aria-hidden="true"
            />
            {iconOnly ? (
                <VisuallyHidden>{label}</VisuallyHidden>
            ) : (
                <span className={styles.label}>{label}</span>
            )}
            {showCount && <span className={styles.count}>{pending}</span>}
        </span>
    );
}

function ConnectedBadge({ sync, ...rest }: PresentationalProps & { sync: SyncStatusSource }) {
    const { tone, pending } = useSyncStatus(sync);
    return <PresentationalBadge {...rest} tone={tone} pending={pending} />;
}

/**
 * Compact pill showing offline-sync status: a tone-colored icon plus a label
 * and optional pending count.
 *
 * Two modes: pass `sync` to have the badge observe an engine via
 * `useSyncStatus` (zero wiring), or pass an explicit `tone` (+ `pending`) to
 * keep it presentational and testable without IndexedDB.
 *
 * @example
 * // Connected — auto-wires the engine:
 * <SyncStatusBadge sync={notesSync} />
 *
 * // Presentational — you own the state:
 * const { tone, pending } = useSyncStatus(notesSync);
 * <SyncStatusBadge tone={tone} pending={pending} />
 */
export function SyncStatusBadge({ sync, ...rest }: SyncStatusBadgeProps) {
    if (sync) return <ConnectedBadge sync={sync} {...rest} />;
    return <PresentationalBadge {...rest} />;
}
