import { useOptionalI18n } from "@/i18n/i18n-context";
import { DATE_RANGE_MESSAGES } from "@/i18n/messages/date-range";
import { isEnglishLocale, useTempestText } from "@/i18n/use-tempest-text";

/** A key of `DateRangePicker`'s own sentences. */
export type DateRangeTextKey = keyof (typeof DATE_RANGE_MESSAGES)["en"];

/** The sentences of `DateRangePicker` and the locale its times are formatted in. */
export interface DateRangeText {
    /** BCP 47 locale for `Intl` (hour labels). */
    locale: string;
    /** One built-in sentence. */
    t: (key: DateRangeTextKey) => string;
}

/**
 * Internal. Same rule as the month names (`useCalendarNames`): the explicit
 * `locale` prop reads the SDK's own table in that language, so a picker asked
 * for in English never mixes in the provider's sentences; otherwise the
 * provider's catalog, then the built-in table; pt-BR with no provider.
 *
 * @param localeProp - The picker's `locale` prop.
 * @returns The resolved locale and sentence lookup.
 */
export function useDateRangeText(localeProp: string | undefined): DateRangeText {
    const i18n = useOptionalI18n();
    const text = useTempestText(DATE_RANGE_MESSAGES);
    const locale = localeProp ?? i18n?.locale ?? "pt-BR";
    if (localeProp) {
        const own = DATE_RANGE_MESSAGES[isEnglishLocale(localeProp) ? "en" : "pt-BR"];
        return { locale, t: (key) => own[key] };
    }
    return { locale, t: (key) => text.t(key) };
}
