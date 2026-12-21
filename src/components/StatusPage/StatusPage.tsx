/**
 * @tempest-limits props-count — a full-screen status page is slots: icon, title,
 * description, meta, actions and children, with tone, headingLevel, as and alert
 * as the switches. Slots are the component.
 */
import { createElement, useContext } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { MainLandmarkContext } from "../AppShell/landmark";
import styles from "./StatusPage.module.css";

/** Color of the icon bubble: brand (`neutral`), `danger` or `warning`. */
export type StatusPageTone = "neutral" | "danger" | "warning";

/** Heading level of the page title. */
export type StatusPageHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface StatusPageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** Icon or illustration in the bubble above the title. Omit for no bubble. */
    icon?: ReactNode;
    /** Color of the icon bubble. Default `"neutral"`. */
    tone?: StatusPageTone;
    /** The page title, rendered as a heading. */
    title: ReactNode;
    /** The sentence under the title. */
    description?: ReactNode;
    /** A small pill under the description: the requested path, an HTTP status, versions, a return time. */
    meta?: ReactNode;
    /** The buttons, centered in a row (stacked at 480 px and below). */
    actions?: ReactNode;
    /** Heading level of `title`. Default `1`: the page usually is the whole screen. */
    headingLevel?: StatusPageHeadingLevel;
    /**
     * Root element. Default `"main"`, filling the viewport — or `"div"` when rendered
     * inside `AppShell`, whose content area already is the `<main>`; there it fills
     * the content area instead. Two nested main landmarks are an accessibility
     * violation, so pass `"div"` under any other layout that owns a `<main>`.
     */
    as?: "main" | "div";
    /**
     * Announce the content as an alert (`role="alert"` on the column, not on the
     * root, so the root keeps its `main` landmark). For a page that replaces the
     * screen after a failure; the reader hears it without moving focus.
     */
    alert?: boolean;
    /** Extra content under the actions — `ErrorPage` puts the technical details here. */
    children?: ReactNode;
}

/**
 * The full-screen layout of a status page: an icon bubble, a heading, a sentence,
 * an optional meta pill, the actions and any extra content, centered.
 *
 * It is the shell `NotFoundPage`, `ErrorPage`, `ForceUpdatePage` and
 * `MaintenancePage` share, exported so an app's own status screen — "sem
 * conexão", "conta suspensa" — looks like the four the SDK ships instead of being
 * one more hand-built page. `EmptyState` is not reused because its title is an
 * `<h4>`: a page that is the whole screen needs the `<h1>`.
 *
 * @example
 * <StatusPage
 *     icon={<CloudOff aria-hidden />}
 *     title="Sem conexão"
 *     description="Verifique sua internet e tente de novo."
 *     actions={<Button onClick={() => window.location.reload()}>Tentar de novo</Button>}
 * />
 */
export function StatusPage({
    icon,
    tone = "neutral",
    title,
    description,
    meta,
    actions,
    headingLevel = 1,
    as,
    alert = false,
    children,
    className,
    ...props
}: StatusPageProps): ReactNode {
    const insideMain = useContext(MainLandmarkContext);
    const root = as ?? (insideMain ? "div" : "main");
    return createElement(
        root,
        {
            ...props,
            className: cn(
                styles.root,
                root === "main" && styles.screen,
                tone !== "neutral" && styles[tone],
                className,
            ),
            "data-tone": tone,
        },
        <div className={styles.content} role={alert ? "alert" : undefined}>
            {icon !== undefined && icon !== null && (
                <div className={styles.icon} aria-hidden="true">
                    {icon}
                </div>
            )}
            {createElement(`h${headingLevel}`, { className: styles.title }, title)}
            {description !== undefined && description !== null && (
                <p className={styles.description}>{description}</p>
            )}
            {meta !== undefined && meta !== null && meta !== false && (
                <div className={styles.meta}>{meta}</div>
            )}
            {actions !== undefined && actions !== null && actions !== false && (
                <div className={styles.actions}>{actions}</div>
            )}
            {children !== undefined && children !== null && children !== false && (
                <div className={styles.extra}>{children}</div>
            )}
        </div>,
    );
}
