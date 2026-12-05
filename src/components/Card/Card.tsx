import type { HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { cn } from "@/utils/cn";
import styles from "./Card.module.css";

export type CardElevation = "flat" | "default" | "raised" | "elevated";

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
    /**
     * Header title. A string renders as an `h3`; any other node is rendered as given.
     * Either way it shares the header row with `actions` and wraps its own text.
     */
    title?: ReactNode;
    /**
     * Header actions, kept on the title's row at the right. They move under the
     * title only when they would leave it less than `--tempest-card-title-min`
     * (default `8rem`).
     */
    actions?: ReactNode;
    footer?: ReactNode;
    flush?: boolean;
    /**
     * Clickable card: the whole card becomes a button. Adds `role="button"`,
     * `tabIndex={0}`, Enter/Space activation of `onClick`, the hover lift and the
     * focus ring. An explicit `role` or `tabIndex` wins.
     */
    interactive?: boolean;
    /** Visual elevation level. Defaults to `default` (subtle shadow + border). */
    elevation?: CardElevation;
}

/**
 * Whether a key event should activate an interactive card.
 *
 * Only events whose target is the card itself count: an Enter typed in an input
 * or a Space on a nested button belongs to that control, not to the card.
 *
 * @param event - The key event the card received.
 * @param key - The activation key being checked.
 * @returns `true` when the card should click itself.
 */
function activates(event: KeyboardEvent<HTMLDivElement>, key: string): boolean {
    return !event.defaultPrevented && event.key === key && event.target === event.currentTarget;
}

/**
 * Card container with optional header (title + actions) and footer slot.
 * Use `flush` when you need to host content (tables, lists) without inner padding.
 *
 * **Header layout (#829).** The title takes the free width and wraps its own text;
 * the actions keep their size at the right of the first line. The header still
 * wraps, so a set of actions too wide to leave the title its `8rem` floor
 * (`--tempest-card-title-min`) moves under it instead of pushing the page
 * sideways (three actions measured 527px inside a 308px header at 390px). Before,
 * the title's whole one-line width counted, and a 203px title next to an 86px
 * button wrapped the button inside a 266px header.
 *
 * **Interactive (#772).** `interactive` makes the card a button for assistive
 * tech and the keyboard, as a native `<button>` behaves: `role="button"`, a tab
 * stop, `Enter` activating on keydown and `Space` on keyup (its keydown is
 * prevented so the page does not scroll). Activation calls `element.click()`, so
 * `onClick` receives the same event a pointer click would. Keys from nested
 * controls are ignored, and a consumer `onKeyDown`/`onKeyUp` that calls
 * `preventDefault()` cancels the activation. Do not nest other interactive
 * elements in an interactive card — a button cannot contain buttons.
 *
 * @param props - See {@link CardProps}.
 * @returns The card element.
 */
export function Card({
    title,
    actions,
    footer,
    flush = false,
    interactive = false,
    elevation = "default",
    className,
    children,
    onKeyDown,
    onKeyUp,
    ...props
}: CardProps) {
    const hasHeader = !!(title || actions);
    return (
        <div
            className={cn(
                styles.card,
                elevation === "flat" && styles.flat,
                elevation === "raised" && styles.raised,
                elevation === "elevated" && styles.elevated,
                interactive && styles.interactive,
                !hasHeader && !flush && styles.padded,
                flush && styles.flush,
                className,
            )}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            {...props}
            onKeyDown={(event) => {
                onKeyDown?.(event);
                if (!interactive) return;
                if (activates(event, " ")) event.preventDefault();
                if (activates(event, "Enter")) event.currentTarget.click();
            }}
            onKeyUp={(event) => {
                onKeyUp?.(event);
                if (interactive && activates(event, " ")) event.currentTarget.click();
            }}
        >
            {hasHeader && (
                <header className={styles.header}>
                    {typeof title === "string" ? (
                        <h3 className={cn(styles.heading, styles.title)}>{title}</h3>
                    ) : (
                        title && <div className={styles.heading}>{title}</div>
                    )}
                    {actions && <div className={styles.actions}>{actions}</div>}
                </header>
            )}
            {hasHeader ? <div className={styles.body}>{children}</div> : children}
            {footer && <footer className={styles.footer}>{footer}</footer>}
        </div>
    );
}
