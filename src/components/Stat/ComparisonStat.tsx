/**
 * @tempest-limits props-count — label, value, unit, previous, changePercent,
 * higherIsBetter, isSnapshot, source, icon, hint, locale and the three label
 * overrides form the comparative KPI contract over Stat + Badge.
 */
import type { HTMLAttributes, ReactNode } from "react";
import { Badge, type BadgeVariant } from "@/components/Badge";
import { COMPARISON_STAT_MESSAGES } from "@/i18n/messages/comparison-stat";
import { useTempestLocale, useTempestText, type TempestLocale } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import { Stat } from "./Stat";
import {
    formatMetricValue,
    formatSignedPercent,
    trendFromChange,
    type MetricUnit,
} from "./metric-format";
import styles from "./Stat.module.css";

/** Optional provenance badge attached to a {@link ComparisonStat}. */
export interface ComparisonStatSource {
    /** Short source label (e.g. `"Gateway"`, `"Banco"`). */
    label: string;
    /** Optional tooltip describing how the source computes the metric. */
    description?: string;
    /** Visual tone of the badge. Default `"neutral"`. */
    variant?: BadgeVariant;
}

export interface ComparisonStatProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
    /** Metric label. */
    label: ReactNode;
    /** Current value, or `null` when missing (renders `"sem dados"`, never `0`). */
    value: number | null;
    /** Display unit controlling numeric formatting. */
    unit: MetricUnit;
    /** Previous period value formatted with the same `unit`. */
    previous?: number | null;
    /** Relative percentage change vs. previous period (e.g. `12.5` → `+12,5%`). */
    changePercent?: number | null;
    /** Whether a rising value is good news. Forwarded to `Stat`. Default `true`. */
    higherIsBetter?: boolean;
    /**
     * Marks a point-in-time snapshot metric: renders a `"agora"` / `"now"` badge
     * and suppresses `delta` and `previous` comparisons.
     */
    isSnapshot?: boolean;
    /** Optional origin/source badge without coupling source names to the SDK. */
    source?: ComparisonStatSource;
    /** Optional leading icon forwarded to `Stat`. */
    icon?: ReactNode;
    /** Optional supporting context line. */
    hint?: ReactNode;
    /** Explicit locale override for number formatting. */
    locale?: TempestLocale;
    /** Override for `tempest.comparisonStat.noData`. */
    noDataLabel?: string;
    /** Override for `tempest.comparisonStat.previous`. */
    previousLabel?: string;
    /** Override for `tempest.comparisonStat.snapshot`. */
    snapshotLabel?: string;
}

/**
 * Comparative KPI card built over {@link Stat} and {@link Badge}.
 *
 * Centralizes the reporting rules repeated across admin dashboards: unit-based
 * formatting (`count`, `currency_brl`, `percent`, `ratio`), strict `null` →
 * `"sem dados"` handling (hiding deltas and prior comparisons), snapshot metrics
 * (`isSnapshot`), and an optional provenance badge (`source`).
 */
export function ComparisonStat({
    label,
    value,
    unit,
    previous,
    changePercent,
    higherIsBetter = true,
    isSnapshot = false,
    source,
    icon,
    hint,
    locale: localeProp,
    noDataLabel: noDataProp,
    previousLabel: previousProp,
    snapshotLabel: snapshotProp,
    className,
    ...props
}: ComparisonStatProps) {
    const text = useTempestText(COMPARISON_STAT_MESSAGES);
    const activeLocale = useTempestLocale(localeProp, "pt-BR");
    const noDataLabel = noDataProp ?? text.t("tempest.comparisonStat.noData");
    const previousLabel = previousProp ?? text.t("tempest.comparisonStat.previous");
    const snapshotLabel = snapshotProp ?? text.t("tempest.comparisonStat.snapshot");

    const isMissing = value === null || !Number.isFinite(value);
    const formattedValue = formatMetricValue(value, unit, {
        locale: activeLocale,
        noDataLabel,
    });

    const showComparison = !isMissing && !isSnapshot;
    const hasDelta =
        showComparison &&
        changePercent !== undefined &&
        changePercent !== null &&
        Number.isFinite(changePercent);
    const delta = hasDelta ? formatSignedPercent(changePercent, activeLocale) : undefined;
    const trend = hasDelta ? trendFromChange(changePercent) : undefined;

    const showPrevious =
        showComparison && previous !== undefined && previous !== null && Number.isFinite(previous);
    const previousLine = showPrevious
        ? `${previousLabel} ${formatMetricValue(previous, unit, { locale: activeLocale, noDataLabel })}`
        : null;

    const composedLabel = source ? (
        <span className={styles.labelRow}>
            <span>{label}</span>
            <Badge variant={source.variant ?? "neutral"} size="sm" title={source.description}>
                {source.label}
            </Badge>
        </span>
    ) : (
        label
    );

    const composedHint =
        previousLine || hint || isSnapshot ? (
            <span className={styles.metaRow}>
                {isSnapshot && (
                    <Badge variant="info" size="sm">
                        {snapshotLabel}
                    </Badge>
                )}
                {previousLine && <span>{previousLine}</span>}
                {hint && <span>{hint}</span>}
            </span>
        ) : undefined;

    return (
        <Stat
            label={composedLabel}
            value={
                isMissing ? <span className={styles.noData}>{formattedValue}</span> : formattedValue
            }
            delta={delta}
            trend={trend}
            higherIsBetter={higherIsBetter}
            icon={icon}
            hint={composedHint}
            className={cn(className)}
            {...props}
        />
    );
}
