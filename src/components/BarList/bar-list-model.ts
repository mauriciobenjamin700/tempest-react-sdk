import type { ReactNode } from "react";

import { clamp, percentOf } from "@/utils/numbers";

/** One entry of a {@link BarList}. */
export interface BarListItem {
    /** What the row is called. Used for accessibility, sorting and `otherLabel`. */
    label: string;
    /** Optional icon or visual element rendered before the label. */
    icon?: ReactNode;
    /** The measured amount. */
    value: number;
    /**
     * Override the computed share (0–100). Pass `null` when the period has no
     * records so the row renders the empty percentage label instead of `0%`.
     */
    percentage?: number | null;
    /** Override the bar colour. Defaults to the chart series token for its position. */
    color?: string;
}

/** How the list orders itself before drawing. */
export type BarListSort = "desc" | "asc" | "none";

/**
 * How bar width is computed.
 *
 * - `"max"` (default): relative to the largest row, so the biggest bar fills the track.
 * - `"percent"`: mapped directly from `percentage` on a `0..100` scale.
 */
export type BarListScale = "max" | "percent";

/** One row, with everything the component needs to draw it. */
export interface BarListRow extends BarListItem {
    /** Share of the total, 0–100, or `null` when explicitly marked as missing data. */
    percentage: number | null;
    /** Bar width, 0–100, according to {@link BarListScale}. */
    width: number;
    /** Position in the original palette cycle. */
    index: number;
}

/** What {@link buildBarListRows} needs to reduce a list into rows. */
export interface BuildBarListRowsOptions {
    /** The rows as given. */
    items: readonly BarListItem[];
    /** Ordering to apply. `"none"` keeps the caller's order. Default `"desc"`. */
    sort?: BarListSort;
    /** How bar width is scaled. Default `"max"`. */
    scale?: BarListScale;
    /** Keep at most this many rows. */
    max?: number;
    /** Aggregate what `max` cut into one row with this label. */
    otherLabel?: string;
}

function aggregatePercentage(cut: readonly BarListItem[]): number | null | undefined {
    if (cut.every((item) => item.percentage === null)) return null;
    if (
        cut.every((item) => typeof item.percentage === "number" && Number.isFinite(item.percentage))
    ) {
        return cut.reduce((sum, item) => sum + (item.percentage ?? 0), 0);
    }
    return undefined;
}

/**
 * Order, truncate and measure the rows.
 *
 * Two different numbers come out of this, and conflating them is the classic bug
 * in a hand-written bar list:
 *
 * - `percentage` is the row's share of the **total**, which is what the label
 *   claims when it reads "32%" (or the caller-supplied `percentage`, including
 *   `null` when the API reports no data for the period).
 * - `width` is relative to the **largest** row when `scale` is `"max"` (default),
 *   so the biggest bar fills the track. Scaling width by the total instead leaves
 *   every bar short in a list of many small values, and the chart stops being
 *   readable exactly when it has the most rows. Pass `scale: "percent"` when the
 *   list compares absolute shares on a `0..100` track.
 *
 * The total counts positive values only. A negative amount draws no bar (a bar of
 * negative width does not exist) and reports 0% unless overridden, but its number
 * is still shown — hiding the row would be worse than showing an odd one.
 *
 * @param options - The rows and how to reduce them.
 * @returns The rows to draw, in order.
 */
export function buildBarListRows(options: BuildBarListRowsOptions): BarListRow[] {
    const { items, sort = "desc", scale = "max", max, otherLabel } = options;
    const usable = items.filter((item) => Number.isFinite(item.value));
    const total = usable.reduce((sum, item) => sum + Math.max(item.value, 0), 0);

    const ordered =
        sort === "none"
            ? [...usable]
            : [...usable].sort((a, b) => (sort === "asc" ? a.value - b.value : b.value - a.value));

    const limit = max !== undefined && max > 0 ? max : ordered.length;
    const kept = ordered.slice(0, limit);
    const cut = otherLabel === undefined ? [] : ordered.slice(limit);

    const shown: BarListItem[] =
        otherLabel !== undefined && cut.length > 1
            ? [
                  ...kept,
                  {
                      label: otherLabel,
                      value: cut.reduce((sum, item) => sum + item.value, 0),
                      percentage: aggregatePercentage(cut),
                  },
              ]
            : [...kept, ...cut];

    const largest = shown.reduce((high, item) => Math.max(high, item.value), 0);

    return shown.map((item, index) => {
        const percentage =
            item.percentage !== undefined
                ? item.percentage
                : percentOf(Math.max(item.value, 0), total);
        const width =
            scale === "percent"
                ? percentage === null || !Number.isFinite(percentage)
                    ? 0
                    : clamp(percentage, 0, 100)
                : percentOf(Math.max(item.value, 0), largest);
        return {
            ...item,
            index,
            percentage,
            width,
        };
    });
}
