import { useMemo } from "react";

import { SELECT_MESSAGES } from "@/i18n/messages/select";
import { useTempestText } from "@/i18n/use-tempest-text";

/** The labels of the entries `withAllOption` and `withEmptyOption` prepend. */
export interface OptionLabels {
    /** The "no filter" entry — `"Todos"`, `"All"`. */
    all: string;
    /** The empty entry of a nullable field — `"— Não definido —"`, `"— Not set —"`. */
    empty: string;
}

/**
 * The labels of the "all" and "empty" option entries in the active language.
 *
 * `withAllOption` and `withEmptyOption` are pure functions — they run outside
 * React, so they cannot read the `I18nProvider` and default to pt-BR. This hook
 * is the bridge: it resolves `tempest.select.all` and `tempest.select.empty`
 * like every default text of the SDK (the app's catalog, then English for
 * `en`/`en-*`, then pt-BR, which is also what it returns with no provider), and
 * the screen passes the result as the helpers' `label`.
 *
 * @returns The two labels, stable while the locale is.
 *
 * @example
 * const labels = useOptionLabels();
 * <Select aria-label="Status" options={withAllOption(toOptions(STATUS), labels.all)} />
 */
export function useOptionLabels(): OptionLabels {
    const { t } = useTempestText(SELECT_MESSAGES);
    return useMemo<OptionLabels>(
        () => ({ all: t("tempest.select.all"), empty: t("tempest.select.empty") }),
        [t],
    );
}
