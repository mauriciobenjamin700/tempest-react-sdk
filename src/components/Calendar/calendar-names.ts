import { useOptionalI18n } from "@/i18n/i18n-context";
import { CALENDAR_MESSAGES } from "@/i18n/messages/calendar";
import { isEnglishLocale, useTempestText } from "@/i18n/use-tempest-text";
import { dateTimeFormat } from "@/utils/intl-cache";

/** The names a month grid prints, in one locale. */
export interface CalendarNames {
    /** Short weekday names, Sunday first, as `Intl` writes them (`"dom."`, `"Sun"`). */
    weekdays: string[];
    /** A month heading, `"dezembro de 2026"` / `"December 2026"`. */
    monthTitle: (date: Date) => string;
    /** A day's accessible name, `"6 de dezembro de 2026"` / `"December 6, 2026"`. */
    dayLabel: (date: Date) => string;
    /** The previous-month button. */
    previous: string;
    /** The next-month button. */
    next: string;
}

/** 5 January 2025 was a Sunday, so day `i` of that week is weekday `i`. */
const A_SUNDAY = 5;

/**
 * Day and month names of `Calendar` and `DateRangePicker`.
 *
 * Internal. The names come from `Intl.DateTimeFormat`, not from a table, so they
 * follow **any** locale: the explicit `locale` prop, else the active
 * `I18nProvider`'s, else `"pt-BR"` — the SDK's default with no provider (#878).
 * Until then both grids printed English names whatever the app's language; the
 * `Intl` output for `en` is the same "Sun" / "January 2026" / "January 6, 2026"
 * they printed, so an English app sees no change. The two button labels are
 * catalog keys (`tempest.calendar.previous`, `tempest.calendar.next`); with an
 * explicit `locale` they come from the SDK's own table in that language instead,
 * so a grid asked for in English never mixes in the provider's sentences.
 *
 * @param localeProp - The component's `locale` prop, a BCP 47 tag.
 * @returns The names, formatted in the resolved locale.
 */
export function useCalendarNames(localeProp: string | undefined): CalendarNames {
    const i18n = useOptionalI18n();
    const text = useTempestText(CALENDAR_MESSAGES);
    const locale = localeProp ?? i18n?.locale ?? "pt-BR";
    const weekday = dateTimeFormat(locale, { weekday: "short" });
    const title = dateTimeFormat(locale, { month: "long", year: "numeric" });
    const day = dateTimeFormat(locale, { dateStyle: "long" });
    const own = localeProp
        ? CALENDAR_MESSAGES[isEnglishLocale(localeProp) ? "en" : "pt-BR"]
        : undefined;
    return {
        weekdays: Array.from({ length: 7 }, (_, i) =>
            weekday.format(new Date(2025, 0, A_SUNDAY + i)),
        ),
        monthTitle: (date) => title.format(date),
        dayLabel: (date) => day.format(date),
        previous: own ? own["tempest.calendar.previous"] : text.t("tempest.calendar.previous"),
        next: own ? own["tempest.calendar.next"] : text.t("tempest.calendar.next"),
    };
}
