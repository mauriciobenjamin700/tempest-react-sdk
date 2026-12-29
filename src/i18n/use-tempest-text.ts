import { useMemo } from "react";

import type { InterpolationValues } from "./create-i18n";
import { fill } from "./fill";
import { useOptionalI18n } from "./i18n-context";
import type { I18nContextValue } from "./i18n-context";

export { fill };

/**
 * A component's built-in sentences, keyed the same in the languages the SDK
 * ships (`pt-BR`, `en`, and optional `pt-PT` overrides over `pt-BR`).
 */
export interface MessageTable<K extends string> {
    "pt-BR": Readonly<Record<K, string>>;
    "pt-PT"?: Readonly<Partial<Record<K, string>>>;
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
 * Whether a locale gets the built-in English table: `en` and `en-*`.
 *
 * @param locale - The active locale, or `undefined` with no provider.
 * @returns `true` for an English locale.
 */
export function isEnglishLocale(locale: string | undefined): boolean {
    return locale !== undefined && /^en(-|$)/i.test(locale);
}

/**
 * Whether a locale gets the built-in European Portuguese overrides: `pt-PT` and `pt-PT-*`.
 *
 * @param locale - The active locale, or `undefined` with no provider.
 * @returns `true` for a European Portuguese locale.
 */
export function isPortuguesePortugalLocale(locale: string | undefined): boolean {
    return locale !== undefined && /^pt-pt(-|$)/i.test(locale);
}

/** The two languages kept by inline component string tables (`Chat`, `Tour`, `FilterBar`, …). */
export type TempestLocale = "pt-BR" | "en";

/** The languages supported by the SDK's built-in `TEMPEST_MESSAGES` catalogs. */
export type TempestCatalogLocale = "pt-BR" | "pt-PT" | "en";

function resolveBuiltinTable<K extends string>(
    table: MessageTable<K>,
    locale: string | undefined,
): Readonly<Record<string, string>> {
    if (isEnglishLocale(locale)) return table.en;
    if (isPortuguesePortugalLocale(locale) && table["pt-PT"]) {
        return { ...table["pt-BR"], ...table["pt-PT"] };
    }
    return table["pt-BR"];
}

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

/**
 * The `locale` a component hands to the SDK components it renders inside
 * itself (`AIChatTurn` → `Markdown` → `CopyButton`).
 *
 * Internal. With a provider and no prop it is `undefined`, so the child resolves
 * from the provider too and reads the app's catalog — a resolved `"pt-BR"` there
 * would count as an explicit prop and skip it. With no provider it is the
 * parent's resolved language, so a child whose standalone default differs
 * (`CopyButton`, English) still speaks the parent's language, as it always did.
 *
 * @param localeProp - The parent's `locale` prop.
 * @param resolved - The parent's resolved language.
 * @returns The `locale` to pass down.
 */
export function useNestedLocale(
    localeProp: TempestLocale | undefined,
    resolved: TempestLocale,
): TempestLocale | undefined {
    const i18n = useOptionalI18n();
    return localeProp ?? (i18n ? undefined : resolved);
}

/** What {@link useTempestStrings} resolves: the language and its sentences. */
export interface TempestStrings<T> {
    /** The language picked, as {@link useTempestLocale} decides it. */
    locale: TempestLocale;
    /** The built-in sentences of that language, with the app's catalog laid over them. */
    strings: T;
}

/**
 * Pick the counted form of a sentence and fill it: `<base>_one` for 1,
 * `<base>_other` otherwise, with `{count}` filled — the same suffixes
 * `createI18n`'s `plural` reads, so a catalog translates both forms under
 * `tempest.<component>.<base>_one` and `_other`.
 *
 * Internal; for the tables {@link useTempestStrings} resolves.
 *
 * @param table - The resolved sentences.
 * @param base - The sentence name without the suffix.
 * @param count - The number the sentence counts.
 * @param params - Other placeholders.
 * @returns The filled sentence.
 */
export function countSentence<B extends string>(
    table: Readonly<Record<`${B}_one` | `${B}_other`, string>>,
    base: B,
    count: number,
    params?: InterpolationValues,
): string {
    const form: `${B}_one` | `${B}_other` = count === 1 ? `${base}_one` : `${base}_other`;
    return fill(table[form], { count, ...params });
}

/**
 * Lay the app's catalog over one built-in table: every string entry, at any
 * depth, is looked up as `<prefix>.<path>` with the built-in sentence as the
 * default. Anything that is not a string or a plain object is kept as is.
 *
 * @param i18n - The active provider.
 * @param builtin - The built-in table, or a nested group of it.
 * @param prefix - The catalog path of `builtin`.
 * @returns A copy with the catalog's sentences in place.
 */
function overlayCatalog(i18n: I18nContextValue, builtin: object, prefix: string): object {
    const resolved: Record<string, unknown> = { ...(builtin as Record<string, unknown>) };
    for (const [key, value] of Object.entries(builtin)) {
        if (typeof value === "string") {
            resolved[key] = i18n.t(`${prefix}.${key}`, undefined, { default: value });
        } else if (value !== null && typeof value === "object") {
            resolved[key] = overlayCatalog(i18n, value, `${prefix}.${key}`);
        }
    }
    return resolved;
}

/**
 * The sentences of a component that keeps its own pt-BR/en table behind a
 * `locale` prop (`FilterPanel`, `VideoPlayer`, `Transfer`, `Chat`, …), read
 * through the app's catalog too.
 *
 * Internal. The language is {@link useTempestLocale}'s. Then, when there is a
 * provider and the component got no `locale` prop, every **string** of the table
 * is looked up in the app's catalog under `<prefix>.<path>` —
 * `tempest.filterPanel.apply`, `tempest.chat.quoteKind.image` — and the built-in
 * sentence is the default (#878). That is what lets a third language translate
 * these components without passing their text props. The tables hold only
 * strings so that this reaches every sentence: one built from a value is a
 * template with `{placeholders}` filled by {@link fill}, and one built from a
 * count is a `<name>_one`/`<name>_other` pair read by {@link countSentence}. An
 * explicit `locale` prop skips the catalog: it asked for the SDK's own table in
 * that language, and a catalog in the provider's language would answer in the
 * wrong one.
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
        return { locale, strings: overlayCatalog(i18n, builtin, prefix) as M[TempestLocale] };
    }, [i18n, locale, localeProp, tables, prefix]);
}

/**
 * One built-in sentence, resolved through a provider that may be absent: the
 * app's catalog under `key`, then the table in English for `en`/`en-*` and in
 * pt-BR otherwise; with no provider, pt-BR.
 *
 * Internal. {@link useTempestText}'s `t`, for a caller that learns the table
 * only at call time — `useDescribeApiError` re-reading the `detail` of an error
 * the SDK threw, whose table travels with the error (#888).
 *
 * @param i18n - The active provider, or `null`.
 * @param table - The built-in sentences.
 * @param key - The sentence.
 * @param params - Values for its `{placeholders}`.
 * @returns The sentence.
 */
export function tempestText<K extends string>(
    i18n: I18nContextValue | null,
    table: MessageTable<K>,
    key: K,
    params?: InterpolationValues,
): string {
    const builtin = resolveBuiltinTable(table, i18n?.locale);
    const fallback = builtin[key] ?? key;
    return i18n ? i18n.t(key, params, { default: fallback }) : fill(fallback, params);
}

/**
 * A component's default texts, resolved through the active `I18nProvider`.
 *
 * Internal: each component passes **its own** table, so a slice that renders an
 * `ErrorState` carries three sentences and not every default of the SDK —
 * `TEMPEST_MESSAGES` merges the same tables for the public catalog. The app's
 * catalog wins under the same key; on a miss the table answers in English for an
 * `en` locale, in European Portuguese for a `pt-PT` locale (falling back to
 * `pt-BR` for identical entries), and in `pt-BR` otherwise. With no provider it
 * returns `pt-BR`, which is what every component printed before (#746) — i18n
 * stays opt-in.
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
        const builtin = resolveBuiltinTable(table, i18n?.locale);
        return {
            t: (key, params) => tempestText(i18n, table, key, params),
            plural: (base, count, params) => {
                const fallback = builtin[`${base}_${count === 1 ? "one" : "other"}`] ?? base;
                return i18n
                    ? i18n.plural(base, count, params, { default: fallback })
                    : fill(fallback, { count, ...params });
            },
        };
    }, [i18n, table]);
}
