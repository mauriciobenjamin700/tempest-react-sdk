import { formatCurrency } from "@/utils/format";
import type { StatTrend } from "./Stat";

/** Declarative display unit supported by {@link ComparisonStat} and {@link formatMetricValue}. */
export type MetricUnit = "count" | "currency_brl" | "percent" | "ratio";

/** Options for {@link formatMetricValue}. */
export interface FormatMetricValueOptions {
    /** BCP 47 locale used for number formatting. Default `"pt-BR"`. */
    locale?: string;
    /** Label returned when the value is `null` or non-finite. */
    noDataLabel?: string;
}

/**
 * Formats a metric value declaratively by unit while keeping `null` strictly
 * distinct from zero.
 *
 * - `"count"`: integer in the active locale (e.g. `1.240`).
 * - `"currency_brl"`: BRL currency via {@link formatCurrency}.
 * - `"percent"`: expects `0..100` (e.g. `72,5%`).
 * - `"ratio"`: two decimal places in the active locale (e.g. `0,42`).
 *
 * @param value - Raw numeric value, or `null` when missing.
 * @param unit - Unit preset.
 * @param options - Locale and missing-data fallback.
 * @returns Formatted label.
 */
export function formatMetricValue(
    value: number | null,
    unit: MetricUnit,
    options: FormatMetricValueOptions = {},
): string {
    const locale = options.locale ?? "pt-BR";
    if (value === null || !Number.isFinite(value)) {
        return options.noDataLabel ?? (/^en(-|$)/i.test(locale) ? "no data" : "sem dados");
    }

    switch (unit) {
        case "count":
            return new Intl.NumberFormat(locale, {
                maximumFractionDigits: 0,
            }).format(value);
        case "currency_brl":
            return formatCurrency(value, { fallback: options.noDataLabel });
        case "percent": {
            const formatted = new Intl.NumberFormat(locale, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
            }).format(value);
            return `${formatted}%`;
        }
        case "ratio":
            return new Intl.NumberFormat(locale, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            }).format(value);
    }
}

/**
 * Formats a percentage change with an explicit sign (`+12,5%`, `-4,5%`, `0,0%`).
 *
 * @param changePercent - Relative percentage variation.
 * @param locale - BCP 47 locale. Default `"pt-BR"`.
 * @returns Signed percentage string.
 */
export function formatSignedPercent(changePercent: number, locale = "pt-BR"): string {
    const formatted = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    }).format(Math.abs(changePercent));
    if (changePercent > 0) return `+${formatted}%`;
    if (changePercent < 0) return `-${formatted}%`;
    return `${formatted}%`;
}

/**
 * Maps a numeric change to a {@link StatTrend} direction without applying
 * `higherIsBetter` polarity (that remains `Stat`'s responsibility).
 *
 * @param changePercent - Relative percentage variation.
 * @returns `"up"`, `"down"` or `"flat"`.
 */
export function trendFromChange(changePercent: number): StatTrend {
    if (changePercent > 0) return "up";
    if (changePercent < 0) return "down";
    return "flat";
}
