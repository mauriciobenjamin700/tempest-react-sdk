import type { ReactNode } from "react";
import { Button } from "@/components/Button";
import { cn } from "@/utils/cn";
import styles from "./ErrorState.module.css";
import { ERROR_STATE_MESSAGES } from "@/i18n/messages/error-state";
import { useTempestText } from "@/i18n/use-tempest-text";
import { isAbortLikeError } from "@/http/errors";

export interface ErrorStateProps {
    title?: ReactNode;
    description?: ReactNode;
    onRetry?: () => void;
    retryLabel?: string;
    icon?: ReactNode;
    className?: string;
    /**
     * The caught error this state reports — typically `query.error`.
     *
     * Only read to decide whether there is a failure at all: when it is an
     * abort ({@link isAbortLikeError} — an `AbortError`, a
     * `SessionSupersededError`, a `ResumableUploadSupersededError`) the
     * component renders nothing, since the person either asked for the stop or
     * is no longer the person the request was for (#895). The text still comes
     * from `title`/`description`.
     */
    error?: unknown;
}

/**
 * Error placeholder with optional retry CTA. Use when a request fails.
 *
 * Pass `error` and an aborted request renders nothing instead of "Algo deu
 * errado" — the same decision `describeApiError` makes when it returns `""`.
 *
 * @example
 * <ErrorState
 *     error={new DOMException("Aborted", "AbortError")}
 *     description="Não foi possível carregar"
 * />
 */
export function ErrorState({
    title,
    description,
    onRetry,
    retryLabel,
    icon,
    className,
    error,
}: ErrorStateProps) {
    const text = useTempestText(ERROR_STATE_MESSAGES);
    if (isAbortLikeError(error)) return null;
    const resolvedDescription: ReactNode =
        description === undefined ? text.t("tempest.errorState.description") : description;
    return (
        <div className={cn(styles.wrapper, className)}>
            <div className={styles.icon}>{icon ?? <AlertIcon />}</div>
            <h4 className={styles.title}>{title ?? text.t("tempest.errorState.title")}</h4>
            {resolvedDescription && <p className={styles.description}>{resolvedDescription}</p>}
            {onRetry && (
                <div className={styles.action}>
                    <Button variant="secondary" onClick={onRetry}>
                        {retryLabel ?? text.t("tempest.errorState.retry")}
                    </Button>
                </div>
            )}
        </div>
    );
}

function AlertIcon() {
    return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
                d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
