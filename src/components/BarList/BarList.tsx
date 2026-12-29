import { useMemo, type HTMLAttributes } from "react";

import { useChartColors } from "@/charts/use-chart-colors";
import { BAR_LIST_MESSAGES } from "@/i18n/messages/bar-list";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";

import {
    buildBarListRows,
    type BarListItem,
    type BarListScale,
    type BarListSort,
} from "./bar-list-model";
import styles from "./BarList.module.css";

export type { BarListItem, BarListScale, BarListSort } from "./bar-list-model";

export interface BarListProps extends Omit<HTMLAttributes<HTMLUListElement>, "children"> {
    /** The rows. Entries whose value is not finite are dropped. */
    items: readonly BarListItem[];
    /** Render the number. Defaults to the value as-is. */
    valueFormatter?: (value: number) => string;
    /** Show each row's share next to its value. Default `false`. */
    showPercentage?: boolean;
    /**
     * Render the percentage label, including the `null` state when an item reports
     * missing data. Defaults to `Math.round(percentage)%` or `emptyPercentageLabel`.
     */
    percentageFormatter?: (percentage: number | null) => string;
    /**
     * Fallback label shown when `row.percentage` is `null` and no
     * `percentageFormatter` is supplied. Defaults to `tempest.barList.noData`.
     */
    emptyPercentageLabel?: string;
    /**
     * How bar widths are scaled. `"max"` (default) fills the track with the largest
     * row; `"percent"` maps `percentage` onto `0..100%`.
     */
    scale?: BarListScale;
    /** Ordering. Default `"desc"`, which is what a ranking means. */
    sort?: BarListSort;
    /** Keep at most this many rows. */
    max?: number;
    /**
     * Label for one aggregated row holding everything `max` cut off.
     *
     * Without it, `max` simply truncates. The aggregate row only appears when more
     * than one row was cut — collapsing a single row into "others" hides its name
     * for nothing.
     */
    otherLabel?: string;
}

/**
 * A ranked distribution: label, proportional bar, value, optional share.
 *
 * The most common chart on an admin panel, and the one the SDK kept sending
 * people to write by hand — `Progress` is a single bar and `Sparkline` is a time
 * series, so a "users per plan" block ended up reimplemented per screen, each
 * with its own CSS and its own `.sort()`.
 *
 * It is a **list**, not a picture: `<ul>` / `<li>` with the value written as
 * text, the bar `aria-hidden` behind it. A screen reader reads "Free, 128, 62%"
 * because that text is there, not because an `aria-label` restates a drawing.
 * Which is also why the label never sits on top of the bar — text over a tinted
 * fill has to be re-verified against that fill, and the SDK has been caught by
 * that twice.
 *
 * Bar width is relative to the **largest** row by default (`scale="max"`), so the
 * biggest bar fills the track; the percentage is the row's share of the **total**.
 * They are different numbers on purpose: a width scaled by the total leaves every
 * bar short in a long list, which is when the chart is needed most. Pass
 * `scale="percent"` when comparing absolute participation on a `0..100` track.
 *
 * Colors come from {@link useChartColors}, the same resolver every chart in the
 * SDK uses, so a theme that declares fewer series than the eight
 * `--tempest-chart-*` slots cycles within its own palette. Reading the tokens
 * through CSS `var()` could not do that: the count lives in
 * `--tempest-chart-count`, which CSS cannot use as a modulus, so a six-color
 * brand palette got the SDK's leftover defaults in rows seven and eight — the
 * exact regression that token exists to prevent. `palette.ts` imports nothing,
 * so this pulls no chart library into the slice.
 *
 * @example
 * <BarList
 *     items={[{ label: "Free", value: 128 }, { label: "Pro", value: 32 }]}
 *     valueFormatter={(n) => `${n} ativos`}
 *     showPercentage
 *     max={5}
 *     otherLabel="Outros"
 * />
 *
 * @param props - Items plus presentation.
 * @returns The list.
 */
export function BarList({
    items,
    valueFormatter,
    showPercentage = false,
    percentageFormatter,
    emptyPercentageLabel,
    scale = "max",
    sort = "desc",
    max,
    otherLabel,
    className,
    ...rest
}: BarListProps) {
    const text = useTempestText(BAR_LIST_MESSAGES);
    const noDataLabel = emptyPercentageLabel ?? text.t("tempest.barList.noData");
    const rows = useMemo(
        () => buildBarListRows({ items, sort, scale, max, otherLabel }),
        [items, sort, scale, max, otherLabel],
    );
    const palette = useChartColors();

    const formatPercentage = (percentage: number | null): string => {
        if (percentageFormatter) return percentageFormatter(percentage);
        if (percentage === null) return noDataLabel;
        return `${Math.round(percentage)}%`;
    };

    return (
        <ul className={cn(styles.list, className)} {...rest}>
            {rows.map((row) => (
                <li key={`${row.label}-${row.index}`} className={styles.item}>
                    <div className={styles.line}>
                        <span className={styles.label}>
                            {row.icon !== undefined && (
                                <span className={styles.icon} aria-hidden="true">
                                    {row.icon}
                                </span>
                            )}
                            {row.icon !== undefined ? (
                                <span className={styles.labelText}>{row.label}</span>
                            ) : (
                                row.label
                            )}
                        </span>
                        <span className={styles.value}>
                            {valueFormatter ? valueFormatter(row.value) : row.value}
                            {showPercentage && (
                                <span className={styles.percentage}>
                                    {formatPercentage(row.percentage)}
                                </span>
                            )}
                        </span>
                    </div>
                    <div className={styles.track} aria-hidden="true">
                        <div
                            className={styles.fill}
                            style={{
                                width: `${row.width}%`,
                                backgroundColor: row.color ?? palette[row.index % palette.length],
                            }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}
