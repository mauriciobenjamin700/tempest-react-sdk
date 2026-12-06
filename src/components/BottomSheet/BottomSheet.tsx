import { useEffect, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEscapeLayer } from "@/components/Portal/escape-layer";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { BOTTOM_SHEET_MESSAGES } from "@/i18n/messages/bottom-sheet";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./BottomSheet.module.css";
import { usePortalHost } from "../Portal/portal-host";

export interface BottomSheetProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
    /** Controlled open state. */
    open: boolean;
    /** Fires when user dismisses (backdrop click, Esc, swipe). */
    onClose: () => void;
    /** Optional title rendered at the top of the sheet. */
    title?: ReactNode;
    /** Show a drag handle indicator at the top. Default `true`. */
    showHandle?: boolean;
    /** When `true`, clicking the backdrop closes the sheet. Default `true`. */
    dismissOnBackdrop?: boolean;
    /** When `true`, pressing Esc closes the sheet. Default `true`. */
    dismissOnEsc?: boolean;
    children?: ReactNode;
}

/**
 * Slide-up modal panel — mobile-style sheet anchored to the bottom edge.
 * Uses portal + safe-area padding + scroll lock, and traps keyboard focus in the
 * sheet like `Modal`: focus enters on open, `Tab` cycles inside and returns to
 * the opener on close.
 *
 * @example
 * const [open, setOpen] = useState(false);
 *
 * <BottomSheet open={open} onClose={() => setOpen(false)} title="Filters">
 *     <FilterForm />
 * </BottomSheet>
 */
export function BottomSheet({
    open,
    onClose,
    title,
    showHandle = true,
    dismissOnBackdrop = true,
    dismissOnEsc = true,
    className,
    children,
    ...props
}: BottomSheetProps) {
    const rootRef = useRef<HTMLDivElement>(null);
    useFocusTrap(rootRef, open);
    useEscapeLayer(open, dismissOnEsc ? onClose : null);

    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previous;
        };
    }, [open]);

    const portalHost = usePortalHost();
    const text = useTempestText(BOTTOM_SHEET_MESSAGES);

    if (!open || !portalHost) return null;

    return createPortal(
        <div ref={rootRef} className={styles.root} role="dialog" aria-modal="true" tabIndex={-1}>
            <div
                className={styles.backdrop}
                onClick={() => dismissOnBackdrop && onClose()}
                aria-hidden="true"
            />
            <div className={cn(styles.sheet, className)} {...props}>
                {showHandle && (
                    <button
                        type="button"
                        className={styles.handle}
                        aria-label={text.t("tempest.bottomSheet.handle")}
                        onClick={onClose}
                    >
                        <span className={styles.handleBar} />
                    </button>
                )}
                {title && <div className={styles.title}>{title}</div>}
                <div className={styles.body}>{children}</div>
            </div>
        </div>,
        portalHost,
    );
}
