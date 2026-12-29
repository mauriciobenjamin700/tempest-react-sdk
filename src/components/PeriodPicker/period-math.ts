/** Built-in civil-day period presets supported by {@link PeriodPicker}. */
export type CalendarPeriodPresetId =
    "yesterday" | "last_7_days" | "current_month" | "last_month" | "custom";

/** Non-custom preset IDs that resolve directly to a `{ start, end }` civil-day pair. */
export type RelativeCalendarPeriodPresetId = Exclude<CalendarPeriodPresetId, "custom">;

/** An entry in the preset bar of {@link PeriodPicker}. */
export interface CalendarPeriodPresetOption {
    /** Stable preset identifier (designed to sync cleanly with URL state). */
    id: CalendarPeriodPresetId;
    /** Optional custom label overriding the built-in i18n label. */
    label?: string;
}

/** A closed civil-day interval formatted as `YYYY-MM-DD`. */
export interface CalendarDateRange {
    start: string;
    end: string;
}

/** Default shortcut bar shipped with {@link PeriodPicker}. */
export const CALENDAR_PERIOD_PRESETS: readonly CalendarPeriodPresetOption[] = [
    { id: "yesterday" },
    { id: "last_7_days" },
    { id: "current_month" },
    { id: "last_month" },
    { id: "custom" },
];

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(isoDate: string): [number, number, number] {
    const match = ISO_DATE_RE.exec(isoDate);
    if (!match) {
        throw new RangeError(`Expected YYYY-MM-DD date string, received "${isoDate}"`);
    }
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function toIsoDate(year: number, month: number, day: number): string {
    const y = String(year).padStart(4, "0");
    const m = String(month).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/**
 * Formats an instant as the civil day (`YYYY-MM-DD`) in an explicit IANA
 * timezone so admins abroad see the exact same "today" as the API.
 *
 * @param now - Reference instant.
 * @param timeZone - IANA timezone identifier (e.g. `"America/Sao_Paulo"`).
 * @returns Civil date string formatted as `YYYY-MM-DD`.
 */
export function todayInTimezone(now: Date, timeZone: string): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);
}

/**
 * Adds a signed integer number of calendar days to a `YYYY-MM-DD` date in pure
 * UTC, immune to DST transitions and the user's local timezone.
 *
 * @param isoDate - Base civil date (`YYYY-MM-DD`).
 * @param days - Number of days to add (negative moves backwards).
 * @returns Resulting civil date (`YYYY-MM-DD`).
 */
export function addCalendarDays(isoDate: string, days: number): string {
    const [year, month, day] = parseIsoDate(isoDate);
    const shifted = new Date(Date.UTC(year, month - 1, day + days));
    return toIsoDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

/**
 * Resolves a relative civil-day preset against an explicit reference day.
 *
 * - `"yesterday"`: previous civil day (`[today - 1, today - 1]`).
 * - `"last_7_days"`: 7 inclusive civil days ending on `today` (`[today - 6, today]`).
 * - `"current_month"`: first day of `today`'s month through `today`.
 * - `"last_month"`: full previous calendar month.
 *
 * @param preset - Non-custom preset identifier.
 * @param today - Reference civil date (`YYYY-MM-DD`), usually from {@link todayInTimezone}.
 * @returns Closed civil-day range `{ start, end }`.
 */
export function resolveCalendarPreset(
    preset: RelativeCalendarPeriodPresetId,
    today: string,
): CalendarDateRange {
    const [year, month] = parseIsoDate(today);
    switch (preset) {
        case "yesterday": {
            const yesterday = addCalendarDays(today, -1);
            return { start: yesterday, end: yesterday };
        }
        case "last_7_days":
            return { start: addCalendarDays(today, -6), end: today };
        case "current_month":
            return { start: toIsoDate(year, month, 1), end: today };
        case "last_month": {
            const endOfPrev = new Date(Date.UTC(year, month - 1, 0));
            const prevYear = endOfPrev.getUTCFullYear();
            const prevMonth = endOfPrev.getUTCMonth() + 1;
            const prevLastDay = endOfPrev.getUTCDate();
            return {
                start: toIsoDate(prevYear, prevMonth, 1),
                end: toIsoDate(prevYear, prevMonth, prevLastDay),
            };
        }
    }
}

function formatSingleIsoDate(isoDate: string, locale: string): string {
    const [year, month, day] = parseIsoDate(isoDate);
    if (/^pt(-|$)/i.test(locale)) {
        return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
    }
    return new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * Formats a civil-day range for display (e.g. `"16/12/2026 a 22/12/2026"` in
 * `pt-BR`), collapsing equal bounds into a single day string.
 *
 * @param start - Start civil date (`YYYY-MM-DD`).
 * @param end - End civil date (`YYYY-MM-DD`).
 * @param locale - BCP 47 locale (default `"pt-BR"`).
 * @param connector - Optional range connector word (defaults to `"a"` for `pt*`, `"to"` otherwise).
 * @returns Human-readable period label.
 */
export function formatIsoDateRange(
    start: string,
    end: string,
    locale = "pt-BR",
    connector?: string,
): string {
    const formattedStart = formatSingleIsoDate(start, locale);
    if (start === end) return formattedStart;
    const formattedEnd = formatSingleIsoDate(end, locale);
    const word = connector ?? (/^pt(-|$)/i.test(locale) ? "a" : "to");
    return `${formattedStart} ${word} ${formattedEnd}`;
}
