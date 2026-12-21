import type { DATE_RANGE_MESSAGES } from "@/i18n/messages/date-range";

/** A range a preset computes: both ends always set. */
export interface ResolvedDateRange {
    start: Date;
    end: Date;
}

/**
 * A shortcut button of `DateRangePicker` ("last 24 hours").
 *
 * The preset stores a **function**, not dates: the range is computed when the
 * user picks it (and again when the app restores the id from the URL), so a
 * screen left open does not keep filtering by the instant it was loaded.
 */
export interface DateRangePreset {
    /**
     * Stable id — what the app keeps in the URL (`?range=24h`) and receives in
     * `onChange`'s second argument.
     */
    id: string;
    /**
     * Button text. Optional only for the ids of {@link RELATIVE_RANGE_PRESETS}
     * (`1h`, `24h`, `7d`, `30d`), whose labels come from the SDK's i18n table;
     * any other preset without a label shows its id.
     */
    label?: string;
    /**
     * Compute the range. Receives the instant of the choice, so a preset written
     * as `() => …` with its own `new Date()` also works.
     */
    range: (now: Date) => ResolvedDateRange;
}

/** What `DateRangePicker` reports next to the range in `onChange`. */
export interface DateRangeChangeDetail {
    /**
     * The id of the preset that produced the range, or `null` when the user
     * picked days or edited a time — the value to serialize (`?range=24h`)
     * instead of the frozen dates.
     */
    preset: string | null;
}

/** The ids of {@link RELATIVE_RANGE_PRESETS}. */
export type RelativeRangePresetId = "1h" | "24h" | "7d" | "30d";

const HOUR_MS = 3_600_000;

/**
 * A range that ends now and starts a fixed number of **hours** earlier.
 *
 * Hours are a duration, so the subtraction is in milliseconds: "last 24 hours"
 * across a daylight-saving change still spans 24 real hours, not 23 or 25.
 *
 * @param hours - The length of the range.
 * @returns The preset's `range` function.
 */
function lastHours(hours: number): (now: Date) => ResolvedDateRange {
    return (now) => ({ start: new Date(now.getTime() - hours * HOUR_MS), end: new Date(now) });
}

/**
 * A range that ends now and starts the same wall-clock time a number of
 * **calendar days** earlier, in the browser's time zone.
 *
 * Days are calendar arithmetic (`setDate(-n)`), the way Grafana's `now-7d`
 * works: "last 7 days" at 10:00 starts at 10:00 seven days ago even when a
 * daylight-saving change in between makes that 167 or 169 hours. Subtracting
 * `n * 24h` instead would start at 09:00 or 11:00.
 *
 * @param days - The length of the range.
 * @returns The preset's `range` function.
 */
function lastDays(days: number): (now: Date) => ResolvedDateRange {
    return (now) => ({
        start: new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - days,
            now.getHours(),
            now.getMinutes(),
            now.getSeconds(),
            now.getMilliseconds(),
        ),
        end: new Date(now),
    });
}

/**
 * The relative ranges of monitoring and log screens: last hour, 24 hours,
 * 7 days and 30 days. Every range ends at the instant of the choice; the hour
 * presets subtract a duration and the day presets subtract calendar days, so
 * both stay right across a daylight-saving change. Labels come from the SDK's
 * i18n table (`tempest.dateRange.lastHour` …), in the picker's locale.
 *
 * @example
 * const [period, setPeriod] = useState<DateRange>({ start: null, end: null });
 *
 * <DateRangePicker presets={RELATIVE_RANGE_PRESETS} value={period} onChange={setPeriod} />
 */
export const RELATIVE_RANGE_PRESETS: readonly DateRangePreset[] = [
    { id: "1h", range: lastHours(1) },
    { id: "24h", range: lastHours(24) },
    { id: "7d", range: lastDays(7) },
    { id: "30d", range: lastDays(30) },
];

/** The i18n key of each built-in preset's label. */
export const PRESET_LABEL_KEYS: Readonly<
    Record<RelativeRangePresetId, keyof (typeof DATE_RANGE_MESSAGES)["en"]>
> = {
    "1h": "tempest.dateRange.lastHour",
    "24h": "tempest.dateRange.last24Hours",
    "7d": "tempest.dateRange.last7Days",
    "30d": "tempest.dateRange.last30Days",
};

/**
 * Recompute the range of a preset id — the read side of keeping
 * `{ preset: "24h" }` in the URL instead of two frozen dates.
 *
 * An unknown, empty or missing id returns `null`, so a hand-edited
 * `?range=abc` falls back to whatever the screen shows by default instead of
 * throwing.
 *
 * @param presets - The presets the picker offers.
 * @param id - The id read from the URL (or anywhere else).
 * @param now - The instant the range ends at. Default: now.
 * @returns The range, or `null` when no preset has that id.
 *
 * @example
 * const { state, set } = useUrlState({ range: "24h" });
 * const [range, setRange] = useState<DateRange>(
 *     () =>
 *         resolveDateRangePreset(RELATIVE_RANGE_PRESETS, state.range) ?? {
 *             start: null,
 *             end: null,
 *         },
 * );
 */
export function resolveDateRangePreset(
    presets: readonly DateRangePreset[],
    id: string | null | undefined,
    now: Date = new Date(),
): ResolvedDateRange | null {
    if (!id) return null;
    const preset = presets.find((candidate) => candidate.id === id);
    return preset ? preset.range(now) : null;
}
