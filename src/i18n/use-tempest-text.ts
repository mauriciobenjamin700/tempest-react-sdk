import { useMemo } from "react";

import type { InterpolationValues } from "./create-i18n";
import { useOptionalI18n } from "./i18n-context";

/**
 * A component's built-in sentences, keyed the same in both languages the SDK
 * ships.
 */
export interface MessageTable<K extends string> {
    "pt-BR": Readonly<Record<K, string>>;
    en: Readonly<Record<K, string>>;
}

/** Resolver for one table of the SDK's default texts, from {@link useTempestText}. */
export interface TempestText<K extends string> {
    /** One sentence, with `{placeholders}` filled from `params`. */
    t: (key: K, params?: InterpolationValues) => string;
    /**
     * A counted sentence: `<base>_one` for 1, `<base>_other` otherwise; fills
     * `{count}`.
     */
    plural: (base: string, count: number, params?: InterpolationValues) => string;
}

/**
 * Fill `{name}` placeholders, leaving unknown ones untouched.
 *
 * Internal; exported for the pure helpers that build a sentence outside React
 * (`describeSeries`) and default to the pt-BR table.
 *
 * @param template - The sentence.
 * @param params - Values per placeholder.
 * @returns The filled sentence.
 */
export function fill(template: string, params?: InterpolationValues): string {
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = params[name];
        return value === undefined ? match : String(value);
    });
}

/**
 * Whether a locale gets the built-in English table: `en` and `en-*`.
 *
 * @param locale - The active locale, or `undefined` with no provider.
 * @returns `true` for an English locale.
 */
export function isEnglishLocale(locale: string | undefined): boolean {
    return locale !== undefined && /^en(-|$)/i.test(locale);
}

/** The two languages the SDK ships built-in sentences for. */
export type TempestLocale = "pt-BR" | "en";

/**
 * The language of a component that takes a `locale` prop with its own pt-BR/en
 * tables (`Chat`, `Tour`, `FilterBar`, …).
 *
 * Internal. The explicit prop wins; otherwise the active `I18nProvider` decides —
 * `en`/`en-*` reads English, anything else pt-BR, the same rule as
 * {@link useTempestText}. With no provider it returns `standalone`, which is the
 * default each component printed before (#746): pt-BR for all of them except
 * `CopyButton`, which has always defaulted to English.
 *
 * @param locale - The component's `locale` prop.
 * @param standalone - The language used when there is no provider at all.
 * @returns The language to render.
 */
export function useTempestLocale(
    locale: TempestLocale | undefined,
    standalone: TempestLocale = "pt-BR",
): TempestLocale {
    const i18n = useOptionalI18n();
    if (locale) return locale;
    if (!i18n) return standalone;
    return isEnglishLocale(i18n.locale) ? "en" : "pt-BR";
}

/** What {@link useTempestStrings} resolves: the language and its sentences. */
export interface TempestStrings<T> {
    /** The language picked, as {@link useTempestLocale} decides it. */
    locale: TempestLocale;
    /** The built-in sentences of that language, with the app's catalog laid over them. */
    strings: T;
}

/**
 * The sentences of a component that keeps its own pt-BR/en table behind a
 * `locale` prop (`FilterPanel`, `VideoPlayer`, `Transfer`, …), read through the
 * app's catalog too.
 *
 * Internal. The language is {@link useTempestLocale}'s. Then, when there is a
 * provider and the component got no `locale` prop, every **string** entry of the
 * table is looked up in the app's catalog under `<prefix>.<entry>` —
 * `tempest.filterPanel.apply` — and the built-in sentence is the default (#878).
 * That is what lets a third language translate these components without passing
 * their text props. Entries that are functions (a sentence built from a count) or
 * nested objects keep the built-in table; those still take the component's text
 * props. An explicit `locale` prop skips the catalog: it asked for the SDK's own
 * table in that language, and a catalog in the provider's language would answer
 * in the wrong one.
 *
 * @param localeProp - The component's `locale` prop.
 * @param tables - The built-in table per language. Module-level, so the result
 *   stays memoized.
 * @param prefix - The catalog prefix, `tempest.<component>`.
 * @param standalone - The language with no provider at all.
 * @returns The language and the resolved sentences, stable while both are.
 */
export function useTempestStrings<M extends Readonly<Record<TempestLocale, object>>>(
    localeProp: TempestLocale | undefined,
    tables: M,
    prefix: string,
    standalone: TempestLocale = "pt-BR",
): TempestStrings<M[TempestLocale]> {
    const i18n = useOptionalI18n();
    const locale = useTempestLocale(localeProp, standalone);
    return useMemo<TempestStrings<M[TempestLocale]>>(() => {
        const builtin: M[TempestLocale] = tables[locale];
        if (!i18n || localeProp) return { locale, strings: builtin };
        const strings: Record<string, unknown> = { ...(builtin as Record<string, unknown>) };
        for (const [key, value] of Object.entries(builtin)) {
            if (typeof value === "string") {
                strings[key] = i18n.t(`${prefix}.${key}`, undefined, { default: value });
            }
        }
        return { locale, strings: strings as M[TempestLocale] };
    }, [i18n, locale, localeProp, tables, prefix]);
}

/**
 * A component's default texts, resolved through the active `I18nProvider`.
 *
 * Internal: each component passes **its own** table, so a slice that renders an
 * `ErrorState` carries three sentences and not every default of the SDK —
 * `TEMPEST_MESSAGES` merges the same tables for the public catalog. The app's
 * catalog wins under the same key; on a miss the table answers in English for an
 * `en` locale and in pt-BR otherwise. With no provider it returns pt-BR, which
 * is what every component printed before (#746) — i18n stays opt-in.
 *
 * The miss is detected through `t`'s `default`, never by comparing the result
 * with the key, for the reason `useDescribeApiError` documents: a placeholder
 * catalog that maps a key to itself is a hit.
 *
 * @param table - The component's built-in sentences.
 * @returns A resolver for the active locale, stable while the locale is.
 */
export function useTempestText<K extends string>(table: MessageTable<K>): TempestText<K> {
    const i18n = useOptionalI18n();
    return useMemo<TempestText<K>>(() => {
        const builtin: Readonly<Record<string, string>> = isEnglishLocale(i18n?.locale)
            ? table.en
            : table["pt-BR"];
        return {
            t: (key, params) => {
                const fallback = builtin[key] ?? key;
                return i18n ? i18n.t(key, params, { default: fallback }) : fill(fallback, params);
            },
            plural: (base, count, params) => {
                const fallback = builtin[`${base}_${count === 1 ? "one" : "other"}`] ?? base;
                return i18n
                    ? i18n.plural(base, count, params, { default: fallback })
                    : fill(fallback, { count, ...params });
            },
        };
    }, [i18n, table]);
}
