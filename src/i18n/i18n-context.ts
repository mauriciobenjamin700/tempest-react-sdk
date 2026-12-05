import { createContext, useContext } from "react";

import type { I18n } from "./create-i18n";

export interface I18nContextValue extends I18n {
    /** Switch the active locale. Persisted when `storageKey` is set. */
    setLocale: (locale: string) => void;
    /** Locales available in the catalog. */
    availableLocales: string[];
}

/**
 * The context `I18nProvider` fills.
 *
 * In its own module, apart from the provider, so that a component reading its
 * default texts through {@link useOptionalI18n} does not pull `createI18n` into
 * every slice that renders it: only the app that mounts a provider pays for the
 * catalog engine (#746).
 */
export const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Access translation helpers when there may be no `I18nProvider` above.
 *
 * Returns `null` instead of throwing, which is what a piece of the SDK needs
 * when it wants to be translated where a catalog exists and still work where one
 * does not — i18n is opt-in in this SDK, and a helper that demanded a provider
 * would turn "you did not configure translations" into a crash.
 *
 * @returns The context value, or `null` outside a provider.
 */
export function useOptionalI18n(): I18nContextValue | null {
    return useContext(I18nContext);
}
