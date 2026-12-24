import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { MissingProviderError } from "@/utils/missing-provider-error";
import { createI18n, type Catalog } from "./create-i18n";
import { I18nContext, type I18nContextValue } from "./i18n-context";

export { useOptionalI18n } from "./i18n-context";
export type { I18nContextValue } from "./i18n-context";

export interface I18nProviderProps {
    children: ReactNode;
    /** Initial locale. */
    locale: string;
    /** Fallback locale used when a key is missing. */
    fallbackLocale?: string;
    /** Translation catalog. */
    messages: Catalog;
    /** localStorage key for persisting the user choice. Pass `null` to disable. Default: `"tempest-locale"`. */
    storageKey?: string | null;
}

function readStored(storageKey: string | null, available: string[]): string | null {
    if (!storageKey || typeof window === "undefined") return null;
    try {
        const value = window.localStorage.getItem(storageKey);
        if (value && available.includes(value)) return value;
        return null;
    } catch {
        return null;
    }
}

/**
 * React provider for the SDK's lightweight i18n. Exposes the translation
 * helpers and a `setLocale` setter to children.
 *
 * @tempest-limits empty-catch — remembering the chosen locale is best-effort. The
 * switch itself is React state and already happened by the time the write runs, so
 * a storage failure costs the preference on the next load and nothing in this one.
 */
export function I18nProvider({
    children,
    locale: initialLocale,
    fallbackLocale,
    messages,
    storageKey = "tempest-locale",
}: I18nProviderProps) {
    const availableLocales = useMemo(() => Object.keys(messages), [messages]);
    const [locale, setLocaleState] = useState<string>(
        () => readStored(storageKey, availableLocales) ?? initialLocale,
    );

    useEffect(() => {
        if (typeof document !== "undefined") {
            document.documentElement.setAttribute("lang", locale);
        }
    }, [locale]);

    const setLocale = useCallback(
        (next: string) => {
            setLocaleState(next);
            if (storageKey && typeof window !== "undefined") {
                try {
                    window.localStorage.setItem(storageKey, next);
                } catch {
                    /* empty */
                }
            }
        },
        [storageKey],
    );

    const value = useMemo<I18nContextValue>(() => {
        const i18n = createI18n({ locale, fallbackLocale, messages });
        return { ...i18n, setLocale, availableLocales };
    }, [locale, fallbackLocale, messages, setLocale, availableLocales]);

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Access translation helpers. Must be used inside an {@link I18nProvider}.
 *
 * @throws {MissingProviderError} When called outside an {@link I18nProvider}.
 */
export function useI18n(): I18nContextValue {
    const ctx = useContext(I18nContext);
    if (!ctx) {
        throw new MissingProviderError(
            "useI18n",
            "I18nProvider",
            "useI18n must be used inside an <I18nProvider>",
        );
    }
    return ctx;
}

/**
 * Shortcut for components that only need the `t` function — avoids destructuring.
 */
export function useTranslate(): I18nContextValue["t"] {
    return useI18n().t;
}
