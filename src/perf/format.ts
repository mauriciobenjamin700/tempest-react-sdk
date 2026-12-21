/**
 * Rendering helpers for the numbers a profiler produces.
 */
import { fallbackText, isAbsent, type FormatFallbackOptions } from "@/utils/absent";
import { numberFormat } from "@/utils/intl-cache";

/** The largest unit {@link formatDurationMs} may climb to. */
export type DurationMaxUnit = "s" | "min" | "h";

/** Options of {@link formatDurationMs}. */
export interface FormatDurationMsOptions extends FormatFallbackOptions {
    /**
     * BCP 47 locale of the decimal separator. Default `"en"`, which is what the
     * function printed before it took options: `"4.32 s"`. Pass `"pt-BR"` for
     * `"4,32 s"`.
     */
    locale?: string;
    /**
     * Fraction digits, fixed, for every unit above milliseconds.
     *
     * Unset, seconds keep two fixed digits (`"4.32 s"`, as always) and minutes and
     * hours show up to one, with no trailing zero (`"3 min"`, `"1.5 h"`): a third
     * of a minute is twenty seconds, so a second decimal there is noise.
     */
    decimals?: number;
    /**
     * The largest unit to climb to. Default `"s"`, which is what the function
     * always did — three minutes read as `"180.00 s"`. `"min"` reads `"3 min"`;
     * `"h"` also turns 90 minutes into `"1.5 h"`.
     */
    maxUnit?: DurationMaxUnit;
}

/** One step of the unit ladder above milliseconds. */
interface DurationStep {
    /** The unit symbol printed after the number. */
    unit: DurationMaxUnit;
    /** Milliseconds in one of this unit. */
    ms: number;
}

/** Seconds, minutes and hours, smallest first. */
const DURATION_STEPS: readonly DurationStep[] = [
    { unit: "s", ms: 1000 },
    { unit: "min", ms: 60_000 },
    { unit: "h", ms: 3_600_000 },
];

/**
 * Round to a number of fraction digits the way `Intl.NumberFormat` does.
 *
 * Used only to decide whether a value would *print* as the next unit's
 * threshold (`"60.00 s"`), so it has to agree with the formatter, not be exact.
 *
 * @param value - The amount in the candidate unit.
 * @param digits - Maximum fraction digits the formatter will keep.
 * @returns The rounded amount.
 */
function roundTo(value: number, digits: number): number {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
}

/**
 * Format a millisecond duration for display.
 *
 * Sub-second values keep millisecond resolution — the interesting range for a
 * single forward pass — and anything longer switches to seconds so a cold
 * start that pays a model download does not read as a five-digit number.
 * Durations under `1 ms` render as `"<1 ms"` rather than `"0 ms"`, which
 * would read as "not measured".
 *
 * The number goes through `Intl.NumberFormat` (cached), so `locale` decides the
 * decimal separator. Grouping is off: `"3725.00 s"` is what the function printed
 * before it knew about locales, and a thousands separator in a duration reads as
 * a decimal one in half the locales that would get it.
 *
 * A unit switches on the **printed** value, not the raw one: `999.6` rounds to
 * `1000`, so it prints `"1.00 s"`, not `"1000 ms"`; with `maxUnit: "min"`,
 * `59 999` prints `"1 min"`, not `"60.00 s"`.
 *
 * @param value Duration in milliseconds. `null`/`undefined` count as absent.
 * @param options Locale, fraction digits, the largest unit and the absent text.
 * @returns The formatted string, or `"—"` (or `options.fallback`) for an absent,
 *   non-finite or negative input.
 *
 * @example
 * ```typescript
 * formatDurationMs(0.04);                          // "<1 ms"
 * formatDurationMs(142.6);                         // "143 ms"
 * formatDurationMs(4321);                          // "4.32 s"
 * formatDurationMs(4321, { locale: "pt-BR" });     // "4,32 s"
 * formatDurationMs(180000, { maxUnit: "min" });    // "3 min"
 * formatDurationMs(5400000, { maxUnit: "h", locale: "pt-BR" }); // "1,5 h"
 * formatDurationMs(NaN);                           // "—"
 * ```
 */
export function formatDurationMs(
    value: number | null | undefined,
    options: FormatDurationMsOptions = {},
): string {
    if (isAbsent(value) || !Number.isFinite(value) || value < 0) return fallbackText(options);
    if (value < 1) return "<1 ms";
    const ms = Math.round(value);
    if (ms < 1000) return `${ms} ms`;

    const { locale = "en", decimals, maxUnit = "s" } = options;
    const allowed = DURATION_STEPS.findIndex((step) => step.unit === maxUnit);
    const digitsOf = (step: DurationStep): [number, number] =>
        decimals !== undefined ? [decimals, decimals] : step.unit === "s" ? [2, 2] : [0, 1];

    let index = 0;
    while (index < allowed) {
        const step = DURATION_STEPS[index] as DurationStep;
        const next = DURATION_STEPS[index + 1] as DurationStep;
        const printed = roundTo(value / step.ms, digitsOf(step)[1]);
        if (printed < next.ms / step.ms) break;
        index += 1;
    }

    const step = DURATION_STEPS[index] as DurationStep;
    const [minimumFractionDigits, maximumFractionDigits] = digitsOf(step);
    const amount = numberFormat(locale, {
        minimumFractionDigits,
        maximumFractionDigits,
        useGrouping: false,
    }).format(value / step.ms);
    return `${amount} ${step.unit}`;
}
