/**
 * @tempest-limits props-count, function-lines — placement plus mobilePlacement is
 * the whole point — a drawer that comes from the side on desktop and from the bottom
 * on a phone — and the rest is the dialog contract the SDK's Modal also has (open,
 * onClose, title, children, footer, closeOnBackdrop, closeOnEsc, hideCloseButton)
 * plus showHandle and fitContent for the sheet affordance.
 */
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEscapeLayer } from "@/components/Portal/escape-layer";
import { cn } from "@/utils/cn";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import styles from "./Drawer.module.css";
import { usePortalHost } from "../Portal/portal-host";
import { COMMON_MESSAGES } from "@/i18n/messages/common";
import { useTempestText } from "@/i18n/use-tempest-text";

export type DrawerPlacement = "right" | "left" | "top" | "bottom";

export interface DrawerProps {
    open: boolean;
    onClose: () => void;
    placement?: DrawerPlacement;
    title?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    closeOnBackdrop?: boolean;
    closeOnEsc?: boolean;
    hideCloseButton?: boolean;
    className?: string;
    /**
     * Auto-switch to bottom-sheet placement on mobile viewports (< md).
     * Modern mobile apps default to bottom drawers; on desktop the original
     * `placement` is preserved.
     */
    mobilePlacement?: DrawerPlacement;
    /** Render a drag handle indicator at the leading edge (bottom-sheet style). */
    showHandle?: boolean;
    /**
     * Size a `top`/`bottom` panel to its content instead of the fixed
     * `min(70dvh, 480px)`, which becomes the ceiling: past it the body scrolls.
     * Side panels are full height and ignore it. Default `false`.
     */
    fitContent?: boolean;
    /**
     * Accessible name for the dialog. Only needed when there is no `title` —
     * with a `title` the dialog is named by it through `aria-labelledby`.
     */
    "aria-label"?: string;
}

/**
 * Sliding side panel. Same building blocks as {@link Modal} but anchored to
 * an edge. Locks body scroll while open, and traps keyboard focus in the panel
 * the same way `Modal` does: focus enters on open, `Tab` cycles inside (portalled
 * panels opened from it included) and returns to the opener on close.
 *
 * Labelled like `Modal`: the `title` is an `h2` that names the dialog through
 * `aria-labelledby`, as in the WAI-ARIA APG dialog pattern, and a titleless
 * drawer should pass `aria-label`. The heading is only rendered when there is a
 * title, so a close-button-only header leaves no empty heading behind. Up to
 * 0.105.0 the title was an `h3` with no link to the dialog: the drawer had no
 * accessible name, failed axe's `heading-order` over a page whose last heading
 * was an `h1`, and left an empty `h3` when it had no title (#947). The panel is a
 * `div`, not an `aside`: ARIA in HTML does not allow the `dialog` role on
 * `aside`, and axe reported it as `aria-allowed-role`.
 */
export function Drawer({
    open,
    onClose,
    placement = "right",
    title,
    children,
    footer,
    closeOnBackdrop = true,
    closeOnEsc = true,
    hideCloseButton = false,
    className,
    mobilePlacement,
    showHandle = false,
    fitContent = false,
    "aria-label": ariaLabel,
}: DrawerProps) {
    const text = useTempestText(COMMON_MESSAGES);
    const { isMobile } = useBreakpoint();
    const effectivePlacement: DrawerPlacement =
        isMobile && mobilePlacement ? mobilePlacement : placement;
    const isSheet = effectivePlacement === "top" || effectivePlacement === "bottom";

    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    useFocusTrap(panelRef, open);
    useEscapeLayer(open, closeOnEsc ? onClose : null);
    useEffect(() => {
        if (!open) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [open, closeOnEsc, onClose]);

    const portalHost = usePortalHost();

    if (!open || !portalHost) return null;

    return createPortal(
        <>
            <div
                className={styles.overlay}
                onClick={() => {
                    if (closeOnBackdrop) onClose();
                }}
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                aria-label={title ? undefined : ariaLabel}
                tabIndex={-1}
                className={cn(
                    styles.panel,
                    styles[effectivePlacement],
                    isSheet && fitContent && styles.fitContent,
                    className,
                )}
            >
                {showHandle && isSheet && (
                    <div
                        className={cn(
                            styles.handle,
                            effectivePlacement === "top" && styles.handleTop,
                        )}
                        aria-hidden
                    />
                )}
                {(title || !hideCloseButton) && (
                    <header className={styles.header}>
                        {title && (
                            <h2 id={titleId} className={styles.title}>
                                {title}
                            </h2>
                        )}
                        {!hideCloseButton && (
                            <button
                                type="button"
                                aria-label={text.t("tempest.common.close")}
                                className={styles.close}
                                onClick={onClose}
                            >
                                <CloseIcon />
                            </button>
                        )}
                    </header>
                )}
                <div className={styles.body}>{children}</div>
                {footer && <footer className={styles.footer}>{footer}</footer>}
            </div>
        </>,
        portalHost,
    );
}

function CloseIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path
                d="M6 6l12 12M6 18L18 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
            />
        </svg>
    );
}
