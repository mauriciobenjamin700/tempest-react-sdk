/**
 * @tempest-limits props-count — the props are the native SDK's `ErrorPage`, one for
 * one (error, reset, onRetry, onGoHome, labels, status, showDetails, copy labels),
 * plus the web's `homeHref` and `as`. Parity with the other platform is the API.
 */
import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { TriangleExclamationPoint } from "lucide-react";
import { isApiError } from "@/http/errors";
import { ERROR_PAGE_MESSAGES } from "@/i18n/messages/status-pages";
import { useTempestText } from "@/i18n/use-tempest-text";
import type { TempestText } from "@/i18n/use-tempest-text";
import { vettedHref } from "@/utils/safe-url";
import { Button } from "../Button";
import { StatusPage } from "../StatusPage";
import type { StatusPageHeadingLevel } from "../StatusPage";
import styles from "./ErrorPage.module.css";

export interface ErrorPageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** The caught error — `ErrorBoundary` passes it. Read for the HTTP status and the details. */
    error?: Error | null;
    /** `ErrorBoundary`'s reset; the retry action calls it when `onRetry` is not set. */
    reset?: () => void;
    /** Retry handler; wins over `reset`. With neither, no retry button. */
    onRetry?: () => void;
    /** Home handler; renders the home action as a `<button>`. Wins over `homeHref`. */
    onGoHome?: () => void;
    /**
     * Web only: the home action as a plain link (a full page load, which is what
     * leaves a crashed render tree behind). Vetted with `safeLinkUrl`. Not a router
     * link on purpose: the boundary often sits above the router.
     */
    homeHref?: string;
    /** Retry label. Default `tempest.errorPage.retry` ("Tentar de novo" / "Try again"). */
    retryLabel?: string;
    /** Home label. Default `tempest.errorPage.home` ("Voltar ao início" / "Back to home"). */
    homeLabel?: string;
    /** Heading. Default depends on the status: generic, 5xx or 503. */
    title?: ReactNode;
    /** Sentence under the heading. Default depends on the status, like `title`. */
    description?: ReactNode;
    /** Icon above the heading. Default a warning triangle; `null` hides it. */
    icon?: ReactNode;
    /** HTTP status to show and to pick the texts by. Default `error.status` when `error` is an API error. */
    status?: number;
    /**
     * Show the error's name, message and stack with a copy button. Default `false`:
     * a stack and a backend message can carry data the person should not see, so
     * turn it on for development or an internal panel —
     * `showDetails={import.meta.env.DEV}`.
     */
    showDetails?: boolean;
    /** Copy button label. Default `tempest.errorPage.copy` ("Copiar detalhes" / "Copy details"). */
    copyLabel?: string;
    /** Copy button label after a copy. Default `tempest.errorPage.copied` ("Copiado!" / "Copied!"). */
    copiedLabel?: string;
    /** Root element; see `StatusPage`'s `as`. Default `"main"`, or `"div"` inside `AppShell`. */
    as?: "main" | "div";
    /** Heading level of the title. Default `1`; lower it when the page is embedded under another `<h1>`. */
    headingLevel?: StatusPageHeadingLevel;
}

/**
 * The full-screen page for a crash — pass it straight to an `ErrorBoundary`.
 *
 * `<ErrorBoundary fallback={ErrorPage}>` type-checks and works: the boundary
 * hands `{ error, reset }` and the retry calls `reset`. It works because this
 * function calls **no hook**. The boundary does not render a function `fallback`
 * as a component, it calls it (`fallback({ error, reset })`) inside its own
 * class `render`, so a component with a hook passed that way throws "Invalid
 * hook call" — measured with a `useState` component, the error the issue's
 * one-liner would have hit. The page with its hooks is the element returned here.
 *
 * Same props and defaults as `ErrorPage` in `tempest-react-native-sdk`. The HTTP
 * variant reads any API error (`isApiError`: a `TempestApiError` or a plain object
 * with `status` and `detail`): a 503 says the service is down, any other 5xx says
 * the server failed, and the status shows in a pill. The content is announced
 * with `role="alert"`. Technical details stay hidden unless `showDetails`.
 *
 * @param props - The page props; `error` and `reset` come from the boundary.
 * @returns The page element.
 *
 * @example
 * <ErrorBoundary fallback={ErrorPage}>
 *     <App />
 * </ErrorBoundary>
 *
 * <ErrorBoundary
 *     fallback={(props) => <ErrorPage {...props} homeHref="/" showDetails={import.meta.env.DEV} />}
 * >
 *     <App />
 * </ErrorBoundary>
 */
export function ErrorPage(props: ErrorPageProps): ReactNode {
    return <ErrorPageContent {...props} />;
}

/**
 * The texts for a status: a 503, any other 5xx, or the generic pair.
 *
 * @param text - The page's resolved table.
 * @param status - The resolved status.
 * @returns The default title and description.
 */
function defaultsFor(
    text: TempestText<keyof (typeof ERROR_PAGE_MESSAGES)["en"]>,
    status: number | undefined,
): { title: string; description: string } {
    if (status === 503) {
        return {
            title: text.t("tempest.errorPage.unavailableTitle"),
            description: text.t("tempest.errorPage.unavailableDescription"),
        };
    }
    if (status !== undefined && status >= 500) {
        return {
            title: text.t("tempest.errorPage.serverTitle"),
            description: text.t("tempest.errorPage.serverDescription"),
        };
    }
    return {
        title: text.t("tempest.errorPage.title"),
        description: text.t("tempest.errorPage.description"),
    };
}

/**
 * The status to show: the prop, else a positive status from an API error.
 *
 * Status `0` is the SDK's "the request never landed" and is not shown as `HTTP 0`.
 *
 * @param error - The caught error.
 * @param status - The `status` prop.
 * @returns The status, or `undefined`.
 */
function resolveStatus(
    error: Error | null | undefined,
    status: number | undefined,
): number | undefined {
    if (status !== undefined) return status;
    if (isApiError(error) && error.status > 0) return error.status;
    return undefined;
}

/**
 * The text copied and shown as details: `Name: message`, then the stack.
 *
 * V8 writes the `Name: message` line at the top of `stack`; Firefox and Safari
 * do not. The head is added only when the stack does not already start with it,
 * so a Chrome crash does not print the message twice.
 *
 * @param error - The caught error.
 * @returns The details text.
 */
function detailsOf(error: Error): string {
    const head = error.name ? `${error.name}: ${error.message}` : error.message;
    if (error.stack?.startsWith(head)) return error.stack;
    return [head, error.stack].filter(Boolean).join("\n\n");
}

/**
 * The page, with its hooks — rendered by {@link ErrorPage} as an element.
 *
 * @param props - The page props.
 * @returns The page.
 */
function ErrorPageContent({
    error,
    reset,
    onRetry,
    onGoHome,
    homeHref,
    retryLabel,
    homeLabel,
    title,
    description,
    icon,
    status,
    showDetails = false,
    copyLabel,
    copiedLabel,
    ...props
}: ErrorPageProps): ReactNode {
    const text = useTempestText(ERROR_PAGE_MESSAGES);
    const resolvedStatus = resolveStatus(error, status);
    const defaults = defaultsFor(text, resolvedStatus);
    const retry = onRetry ?? reset;
    const home = homeLabel ?? text.t("tempest.errorPage.home");
    const href = vettedHref(homeHref);
    const homeAction =
        onGoHome !== undefined ? (
            <Button variant="secondary" onClick={onGoHome}>
                {home}
            </Button>
        ) : href !== undefined ? (
            <Button variant="secondary" href={href}>
                {home}
            </Button>
        ) : null;
    return (
        <StatusPage
            {...props}
            alert
            tone="danger"
            icon={icon === undefined ? <TriangleExclamationPoint /> : icon}
            title={title ?? defaults.title}
            description={description === undefined ? defaults.description : description}
            meta={
                resolvedStatus !== undefined ? <code>{`HTTP ${resolvedStatus}`}</code> : undefined
            }
            actions={
                retry || homeAction ? (
                    <>
                        {retry && (
                            <Button onClick={retry}>
                                {retryLabel ?? text.t("tempest.errorPage.retry")}
                            </Button>
                        )}
                        {homeAction}
                    </>
                ) : undefined
            }
        >
            {showDetails && error ? (
                <ErrorDetails
                    details={detailsOf(error)}
                    label={text.t("tempest.errorPage.details")}
                    copyLabel={copyLabel ?? text.t("tempest.errorPage.copy")}
                    copiedLabel={copiedLabel ?? text.t("tempest.errorPage.copied")}
                />
            ) : undefined}
        </StatusPage>
    );
}

/** How long the copy button reads "Copiado!" before going back, in ms. */
const COPIED_RESET_MS = 2000;

/**
 * The scrollable details block with its copy button.
 *
 * @tempest-limits empty-catch — `navigator.clipboard.writeText` rejects outside a
 * secure context, without focus or without permission. None is recoverable here;
 * the button simply never reads "Copiado!", which is the feedback needed.
 *
 * @param props - The details text and the labels.
 * @returns The block.
 */
function ErrorDetails({
    details,
    label,
    copyLabel,
    copiedLabel,
}: {
    details: string;
    label: string;
    copyLabel: string;
    copiedLabel: string;
}): ReactNode {
    const [copied, setCopied] = useState<boolean>(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
        () => () => {
            if (timer.current !== null) clearTimeout(timer.current);
        },
        [],
    );
    const copy = async (): Promise<void> => {
        try {
            await navigator.clipboard.writeText(details);
            setCopied(true);
            if (timer.current !== null) clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), COPIED_RESET_MS);
        } catch {
            /* empty */
        }
    };
    return (
        <section className={styles.details} aria-label={label}>
            <div className={styles.detailsHeader}>
                <span className={styles.detailsLabel}>{label}</span>
                <Button size="sm" variant="secondary" onClick={() => void copy()}>
                    {copied ? copiedLabel : copyLabel}
                </Button>
            </div>
            <pre className={styles.detailsText} tabIndex={0}>
                {details}
            </pre>
        </section>
    );
}
