/**
 * @tempest-limits props-count, function-lines — size, fullscreen and
 * fullscreenOnMobile are three distinct decisions (a fixed width, always full, full
 * only on a phone), and the rest is the dialog contract: open, onClose, title,
 * children, footer, closeOnBackdrop, closeOnEsc, hideCloseButton. The body is the
 * focus trap and the scroll lock, which must be installed and torn down together.
 */
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEscapeLayer } from "@/components/Portal/escape-layer";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { cn } from "@/utils/cn";
import styles from "./Modal.module.css";
import { usePortalHost } from "../Portal/portal-host";
import { COMMON_MESSAGES } from "@/i18n/messages/common";
import { useTempestText } from "@/i18n/use-tempest-text";

export type ModalSize = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";

export interface ModalProps {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    size?: ModalSize;
    closeOnBackdrop?: boolean;
    closeOnEsc?: boolean;
    className?: string;
    hideCloseButton?: boolean;
    /** Force fullscreen at all breakpoints. */
    fullscreen?: boolean;
    /** Auto-fullscreen on mobile viewports (< 640px). Default `false`. */
    fullscreenOnMobile?: boolean;
    /**
     * Accessible name for the dialog. Only needed when there is no `title` —
     * with a `title` the dialog is named by it through `aria-labelledby`.
     */
    "aria-label"?: string;
}

/**
 * Portal-rendered modal dialog with backdrop, Esc handler, and slots for
 * header/body/footer. Locks body scroll while open.
 *
 * Keyboard focus is trapped in the dialog while it is open (`useFocusTrap`): it
 * enters on the first tab stop — or the dialog itself when there is none —,
 * `Tab`/`Shift+Tab` cycle inside it, including the panels of a `Popover` or
 * `HoverCard` opened from it, and closing returns focus to the element that
 * opened it. `aria-modal="true"` tells a screen reader the page behind is inert;
 * the trap is what makes that true for the keyboard.
 *
 * The `dialog` role needs an accessible name: a `title` supplies it via
 * `aria-labelledby`, and a titleless dialog should pass `aria-label`. The
 * header heading is only rendered when there is a title, so a close-button-only
 * header does not leave an empty heading behind.
 *
 * The title is an `h2`, as in the WAI-ARIA APG modal dialog pattern: a dialog is
 * a context of its own, opened on top of whatever page is there. It was an `h3`
 * until issue #935, and axe's `heading-order` failed every `Modal` opened over a
 * page whose last heading was an `h1` — the `h1 → h3` jump. `heading-order` only
 * reports a level that rises by more than one, so an `h2` cannot fail it after
 * any heading. Nodes `heading-order` reported in jsdom (axe-core 4.14.1, the
 * whole `document.body`), per title tag:
 *
 * | Page behind the dialog              | `h3` | `h2` | `h1` | `div` |
 * | ----------------------------------- | ---- | ---- | ---- | ----- |
 * | `h1` only                           | 1    | 0    | 0    | 0     |
 * | `h1 > h2 > h3`                      | 0    | 0    | 0    | 0     |
 * | no heading                          | 0    | 0    | 0    | 0     |
 * | `AppShell` + `Page title`           | 1    | 0    | 0    | 0     |
 * | `ProfilePage` + its `ConfirmDialog` | 1    | 0    | 0    | 0     |
 * | `h1`, dialog body with an `h3`      | 1    | 0    | 1    | 1     |
 *
 * An `h1` would make a second top-level heading and a `div` would drop the title
 * from heading navigation, and both still fail a body that carries its own
 * headings. Headings inside `children` start at `h3`: the one layout the `h3`
 * title passed and the `h2` fails is a body starting at `h4` — and that body
 * already failed over a page with only an `h1`. A `headingLevel` prop was not
 * added, since no measured case needs a title level other than `h2`.
 */
export function Modal({
    open,
    onClose,
    title,
    children,
    footer,
    size = "md",
    closeOnBackdrop = true,
    closeOnEsc = true,
    className,
    hideCloseButton = false,
    fullscreen = false,
    fullscreenOnMobile = false,
    "aria-label": ariaLabel,
}: ModalProps) {
    const text = useTempestText(COMMON_MESSAGES);
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    useFocusTrap(dialogRef, open);
    useEscapeLayer(open, closeOnEsc ? onClose : null);
    useEffect(() => {
        if (!open) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [open]);

    const portalHost = usePortalHost();

    if (!open || !portalHost) return null;

    return createPortal(
        <div
            className={styles.overlay}
            role="presentation"
            onClick={() => {
                if (closeOnBackdrop) onClose();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                aria-labelledby={title ? titleId : undefined}
                aria-label={title ? undefined : ariaLabel}
                className={cn(
                    styles.dialog,
                    sizeClassName(size),
                    fullscreen && styles.fullscreen,
                    fullscreenOnMobile && styles.fullscreenOnMobile,
                    className,
                )}
                onClick={(event) => event.stopPropagation()}
            >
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
                                className={styles.close}
                                aria-label={text.t("tempest.common.close")}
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
        </div>,
        portalHost,
    );
}

/**
 * Resolve the width class for a {@link ModalSize}.
 *
 * `2xl`/`3xl` are not valid CSS identifiers, so their rules are `.size2Xl` and
 * `.size3Xl` — spelled exactly as the build exports them. The build camelCases
 * CSS-module keys (`localsConvention: "camelCaseOnly"`), which turns `.size2xl`
 * into the key `size2Xl`; a lookup of `styles.size2xl` was `undefined` in `dist/`
 * and both sizes rendered with no `max-width` at all (issue #405).
 *
 * @param size - The requested modal size.
 * @returns The CSS-module class name for that size.
 */
function sizeClassName(size: ModalSize): string | undefined {
    if (size === "2xl") return styles.size2Xl;
    if (size === "3xl") return styles.size3Xl;
    return styles[size];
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
