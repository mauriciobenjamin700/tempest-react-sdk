import type { HTMLAttributes, ReactNode } from "react";
import { Wrench } from "lucide-react";
import { useOptionalI18n } from "@/i18n/i18n-context";
import type { I18nContextValue } from "@/i18n/i18n-context";
import { MAINTENANCE_PAGE_MESSAGES } from "@/i18n/messages/status-pages";
import { useTempestText } from "@/i18n/use-tempest-text";
import { formatDateTime } from "@/utils/format";
import { vettedHref } from "@/utils/safe-url";
import { Button } from "../Button";
import { StatusPage } from "../StatusPage";
import type { StatusPageHeadingLevel } from "../StatusPage";

export interface MaintenancePageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** Heading. Default `tempest.maintenance.title` ("Em manutenção" / "Under maintenance"). */
    title?: ReactNode;
    /** Sentence under the heading. Default `tempest.maintenance.description`. */
    description?: ReactNode;
    /** Icon above the heading. Default a wrench; `null` hides it. */
    icon?: ReactNode;
    /**
     * Expected return, shown as "Previsão de retorno: …" — formatted in the active
     * `I18nProvider`'s locale (short date and time), or as `dd/MM/yyyy HH:mm` with
     * no provider. An invalid date hides the line.
     */
    until?: Date | string;
    /** Retry handler — re-check the API. With none, no retry button. */
    onRetry?: () => void;
    /** Retry label. Default `tempest.maintenance.retry` ("Tentar de novo" / "Try again"). */
    retryLabel?: string;
    /**
     * External status page, opened in a new tab. Vetted with `safeLinkUrl`: a
     * rejected URL hides the link.
     */
    statusUrl?: string;
    /** Status link label. Default `tempest.maintenance.status` ("Ver status do serviço" / "View service status"). */
    statusLabel?: string;
    /** Root element; see `StatusPage`'s `as`. Default `"main"`, or `"div"` inside `AppShell`. */
    as?: "main" | "div";
    /** Heading level of the title. Default `1`; lower it when the page is embedded under another `<h1>`. */
    headingLevel?: StatusPageHeadingLevel;
}

/**
 * Format the expected return in the provider's locale, or pt-BR without one.
 *
 * @param i18n - The active provider, or `null`.
 * @param until - The expected return.
 * @returns The formatted date and time, or `""` when the date is invalid.
 */
function formatUntil(i18n: I18nContextValue | null, until: Date | string): string {
    const date = until instanceof Date ? until : new Date(until);
    if (Number.isNaN(date.getTime())) return "";
    if (!i18n) return formatDateTime(date);
    return i18n.formatDate(date, { dateStyle: "short", timeStyle: "short" });
}

/**
 * The page shown while the backend is down for maintenance.
 *
 * Same name, props and defaults as `MaintenancePage` in `tempest-react-native-sdk`.
 * Two differences, both from the platform: the status page is a real link
 * (`<a target="_blank">`, so it keeps middle click and the URL preview) where
 * native calls `Linking.openURL` — which is why the native `onError` for a failed
 * open does not exist here — and `until` is formatted in the provider's locale
 * rather than always in pt-BR.
 *
 * @example
 * if (health.status === 503) {
 *     return (
 *         <MaintenancePage
 *             until={health.retryAt}
 *             onRetry={() => health.refetch()}
 *             statusUrl="https://status.example.com"
 *         />
 *     );
 * }
 */
export function MaintenancePage({
    title,
    description,
    icon,
    until,
    onRetry,
    retryLabel,
    statusUrl,
    statusLabel,
    ...props
}: MaintenancePageProps): ReactNode {
    const text = useTempestText(MAINTENANCE_PAGE_MESSAGES);
    const i18n = useOptionalI18n();
    const when = until === undefined ? "" : formatUntil(i18n, until);
    const href = vettedHref(statusUrl);
    return (
        <StatusPage
            {...props}
            tone="warning"
            icon={icon === undefined ? <Wrench /> : icon}
            title={title ?? text.t("tempest.maintenance.title")}
            description={
                description === undefined ? text.t("tempest.maintenance.description") : description
            }
            meta={when ? text.t("tempest.maintenance.until", { date: when }) : undefined}
            actions={
                onRetry || href ? (
                    <>
                        {onRetry && (
                            <Button onClick={onRetry}>
                                {retryLabel ?? text.t("tempest.maintenance.retry")}
                            </Button>
                        )}
                        {href && (
                            <Button variant="secondary" href={href} target="_blank">
                                {statusLabel ?? text.t("tempest.maintenance.status")}
                            </Button>
                        )}
                    </>
                ) : undefined
            }
        />
    );
}
