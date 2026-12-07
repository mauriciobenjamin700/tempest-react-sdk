import { useCallback } from "react";

import { useOptionalI18n } from "../i18n/i18n-context";
import { API_ERROR_MESSAGES } from "../i18n/messages/api-error";
import { tempestText, useTempestText } from "../i18n/use-tempest-text";
import type { DescribeApiErrorOptions } from "./describe-api-error";
import {
    API_ERROR_OFFLINE_KEY,
    API_ERROR_VALIDATION_KEY,
    describeApiError,
} from "./describe-api-error";
import { TempestApiError } from "./errors";
import { sdkErrorText } from "./sdk-error";

/**
 * {@link describeApiError} with its sentences resolved through the active
 * `I18nProvider`.
 *
 * The funnel is not duplicated — this hook only supplies the strings and calls
 * the pure function. Which is also why both exist: the pure one runs in an
 * interceptor or a logger, where there is no React tree to read a context from,
 * and this one runs in a component without every caller passing translations
 * down by hand.
 *
 * Two kinds of sentence go through the catalog (`TEMPEST_MESSAGES`, keys
 * `tempest.error.*`):
 *
 * - the fixed `offline` and `validation` sentences;
 * - the `detail` of an error **the SDK itself threw** — a file over the
 *   pre-signed limit, an expired upload link, a refused redirect (#888). The
 *   throw sites are pure and write pt-BR; the hook re-reads that sentence in the
 *   active locale. A `detail` the backend sent is shown as is: it is already
 *   the server's sentence.
 *
 * The app's catalog wins under the same key; on a miss an `en`/`en-*` locale
 * reads the English table and any other the pt-BR one. With no provider it is
 * pt-BR, which is what every app printed before — i18n stays opt-in. The miss is
 * the i18n layer's answer, through `t`'s `default`, never a comparison of the
 * result with the key: a placeholder catalog that maps
 * `"tempest.error.offline"` to itself is a hit.
 *
 * The per-call options are the pure function's, and they still win: a screen
 * that knows the backend codes it can hit passes `codes` at the call site while
 * the translated sentences keep coming from the provider.
 *
 * An abort ({@link isAbortLikeError}) comes out as `""`, exactly as from the
 * pure function: there is nothing to translate.
 *
 * @example
 * const describe = useDescribeApiError();
 * const { mutate } = useMutation({
 *     mutationFn: save,
 *     onError: (error) => toast(describe(error, t("orders.saveFailed"))),
 * });
 *
 * @returns A stable `(error, fallback, options?) => string` function.
 */
export function useDescribeApiError(): (
    error: unknown,
    fallback: string,
    options?: DescribeApiErrorOptions,
) => string {
    const i18n = useOptionalI18n();
    const text = useTempestText(API_ERROR_MESSAGES);

    return useCallback(
        (error: unknown, fallback: string, options?: DescribeApiErrorOptions) => {
            const authored = sdkErrorText(error);
            const subject =
                authored && error instanceof TempestApiError
                    ? new TempestApiError({
                          status: error.status,
                          code: error.code,
                          requestId: error.requestId,
                          fields: error.fields,
                          body: error.body,
                          detail: tempestText(i18n, authored.table, authored.key, authored.params),
                      })
                    : error;
            return describeApiError(subject, fallback, {
                offline: text.t(API_ERROR_OFFLINE_KEY),
                validation: text.t(API_ERROR_VALIDATION_KEY),
                ...options,
            });
        },
        [i18n, text],
    );
}
