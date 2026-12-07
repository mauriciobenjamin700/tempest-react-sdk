// The last mile of error handling: a typed error is what code reads, a sentence
// is what a person reads, and every app was writing the funnel between the two.
// The case everyone forgets is the request that never reached the server, which
// without special handling renders as the nonsense "erro 0".

import { API_ERROR_MESSAGES } from "../i18n/messages/api-error";
import { isAbortLikeError, isApiError, syntheticDetail } from "./errors";

/** The fixed sentences {@link describeApiError} may need. */
export interface ApiErrorStrings {
    /** Shown when the request never reached the server. */
    offline: string;
    /**
     * Shown when the backend rejected the payload field by field.
     *
     * The per-field messages are on `error.fields`, to be attached to the inputs
     * themselves; this sentence is what the toast says.
     *
     * It does not apply to the one rejection that named a single field with a
     * finished sentence — there the server's own `detail` is shown instead, since
     * it is the same string `fields` carries. Pass `useDetail: false` to force
     * this sentence in that case too.
     */
    validation: string;
}

/**
 * PT-BR defaults, used when no strings are supplied and no `I18nProvider` is
 * mounted (under one, `useDescribeApiError` reads the `tempest.error.*` catalog).
 *
 * The SDK's copy is pt-BR everywhere else (`FilterBar`, `DataTable`, `Chat`), so
 * the default here matches rather than introducing an English string that only
 * shows up on a network failure.
 */
export const DEFAULT_API_ERROR_STRINGS: ApiErrorStrings = {
    offline: API_ERROR_MESSAGES["pt-BR"]["tempest.error.offline"],
    validation: API_ERROR_MESSAGES["pt-BR"]["tempest.error.validation"],
};

/**
 * Translation key the {@link useDescribeApiError} hook looks up.
 *
 * A catalog that does not define it falls back to the SDK's own sentence —
 * English under an `en`/`en-*` provider, {@link DEFAULT_API_ERROR_STRINGS}
 * otherwise (#888) — never to the raw key.
 */
export const API_ERROR_OFFLINE_KEY = "tempest.error.offline";

/**
 * Translation key for the validation sentence, looked up the same way as
 * {@link API_ERROR_OFFLINE_KEY}.
 */
export const API_ERROR_VALIDATION_KEY = "tempest.error.validation";

/**
 * Everything {@link describeApiError} accepts beyond the error and the fallback.
 *
 * Extends the fixed sentences rather than sitting beside them, so a caller that
 * already passed `{ offline, validation }` keeps compiling untouched.
 */
export interface DescribeApiErrorOptions extends Partial<ApiErrorStrings> {
    /**
     * Maps the backend's programmatic `code` to a sentence in your language.
     *
     * The client already surfaces `code` on `ApiError`, but without this every
     * app writes the same `switch` over it. A hit here wins over every other
     * step: it is the only sentence written for that exact case, by someone who
     * knew both the backend contract and the screen it lands on.
     */
    codes?: Readonly<Record<string, string>>;
    /**
     * Maps an HTTP status to a sentence, for the failures that arrive with no
     * useful body.
     *
     * `codes` covers the cases the backend named; this covers the ones it did
     * not. The reference case is the `403` of an admin-only route: the body
     * carries a generic `detail` (or none), so the funnel fell through to the
     * fallback and an administrator read "Não foi possível carregar" when the
     * fact that answers their question is "esta listagem é só para
     * administradores".
     *
     * Checked after `codes` and **before** the backend's `detail`: a generic
     * sentence emitted by the framework is worse than the one the app wrote for
     * that status. `useDetail: false` remains the way to suppress `detail`
     * entirely.
     *
     * A `0` key is honoured like any other, ahead of the offline sentence —
     * `statuses` is the caller's explicit map, and the fixed `offline` string is
     * already the way to reword that case. Status `0` covers a request that
     * never landed **and** one abandoned by the client timeout, so an app that
     * maps it is taking both.
     */
    statuses?: Readonly<Record<number, string>>;
    /**
     * Whether the backend's `detail` may be shown when no `code` matched.
     * Default `true`.
     *
     * Set it to `false` when `detail` is written for developers rather than
     * users, or when it could echo internals — the result is then always either
     * a sentence you wrote or the fallback.
     */
    useDetail?: boolean;
}

/**
 * Whether the browser currently reports itself as offline.
 *
 * `fetch` rejects a network failure with a plain `TypeError` whose message
 * differs per browser ("Failed to fetch", "NetworkError when attempting to fetch
 * resource.", "Load failed"), so sniffing the message is not portable. The online
 * flag is, and it is the signal that matters for the sentence being chosen.
 *
 * @returns `true` only when the environment positively says it is offline.
 */
function browserIsOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Whether `fields` is the flattened single-field envelope, carrying `detail`.
 *
 * The check is identity rather than shape-sniffing. `collectFields` has exactly
 * two sources: FastAPI's `detail` **list**, whose entries are the per-issue
 * messages, and the flattened envelope, whose one entry is built from the same
 * string that becomes `ApiError.detail`. So one entry equal to `detail` can only
 * have come from the second, and returning `detail` there shows the string the
 * form is already about to attach to that input.
 *
 * @param fields - The error's field messages.
 * @param detail - `error.detail`, already trimmed.
 * @param status - The HTTP status, to recognise the synthetic `Erro <status>`
 *     that stands in when the body carried no message at all.
 * @returns Whether `detail` is safe to show as the sentence.
 */
function singleFieldSentence(
    fields: Record<string, string>,
    detail: string,
    status: number,
): boolean {
    if (detail === "" || detail === syntheticDetail(status)) return false;
    const messages = Object.values(fields);
    return messages.length === 1 && messages[0].trim() === detail;
}

/**
 * Turn any caught value into a sentence worth showing.
 *
 * Before the funnel, an abort ({@link isAbortLikeError}: an `AbortError`, a
 * `SessionSupersededError`, a `ResumableUploadSupersededError`) returns
 * `""`, meaning **show nothing**. The person asked for the stop, or is no
 * longer the person the operation was for; any sentence would be about
 * nothing they did. Until #895 all three fell through to `fallback` (or to
 * the offline sentence while offline), and every app had to remember the
 * filter that the errors' own JSDoc asked for. The return type stays
 * `string` so no caller stops compiling: `""` is falsy for a
 * `{message && <Alert />}`, `useToast()` drops a toast with no text, and
 * `ErrorState` renders nothing when given the `error`. Code that needs the
 * decision before calling the funnel uses {@link isAbortLikeError}.
 *
 * The funnel, in order:
 *
 * 0. `codes[error.code]` — the sentence you wrote for that exact backend case.
 *    Checked first because nothing the funnel derives can beat it, and because a
 *    request that never landed carries no `code` for it to shadow.
 * 0.5. `statuses[error.status]` — the sentence for a whole class of failure,
 *    for the errors that arrive with no useful body. It beats the backend's
 *    `detail`, because a generic line emitted by the framework is worse than the
 *    one the app wrote for that status, and it beats the offline sentence when
 *    the caller maps `0` explicitly.
 * 1. A request that never reached the server — `status === 0`, or a non-API
 *    error thrown while the browser reports itself offline — produces the
 *    offline sentence. This is the step apps skip, and skipping it renders
 *    "erro 0" or a raw `TypeError` at the user.
 * 2. A validation rejection — `error.fields` is set — produces the validation
 *    sentence, **not** `detail`. On a FastAPI `422` the `detail` line is assembled
 *    from the backend's field paths and the validator's own wording
 *    (`"items.0.price: Input should be greater than 0"`), which is right for a
 *    log and wrong for a person: it is half English in a pt-BR screen and it
 *    names internals. The per-field messages stay on `fields`, where a form can
 *    attach them to the inputs that failed.
 *
 *    **Unless the rejection named exactly one field and its message is
 *    `detail` itself**, in which case `detail` is returned. That is not a guess
 *    about the text: `collectFields` fills a single entry from `detail` only for
 *    the flattened envelope a `tempest-fastapi-sdk` backend sends, where the
 *    server wrote one finished sentence about one field (`"CPF ou CNPJ
 *    inválido"`). Returning it shows the same string that is already on
 *    `fields`, so nothing is invented and nothing is lost. The assembled FastAPI
 *    line never reaches this branch, because it comes from the `detail` **list**
 *    and its entries are the per-issue messages, not `detail`.
 *
 *    This is a fix, not a preference. Before `namedField` shipped in 0.54.0,
 *    `fields` was empty against that backend and the sentence reached the user
 *    through step 3; filling `fields` silently replaced it with "Confira os
 *    campos destacados", which presumes a screen that highlights fields — and
 *    no app highlighted anything on the day of the bump.
 *
 *    `useDetail: false` still suppresses it, and is the way to force the fixed
 *    sentence for a backend whose text is written for developers. `validation`
 *    does **not** override it, and that is on purpose: its own contract is the
 *    sentence for a payload rejected *field by field*, which one field carrying
 *    one finished sentence is not — and `useDescribeApiError` always passes
 *    `validation`, so treating it as an override would mean the branch never ran
 *    for any component, which is every caller that matters here.
 * 3. The backend's own `detail`, which is the most specific thing available and
 *    is already written for a person — unless `useDetail: false` says that text
 *    is for developers.
 * 4. `fallback`, with `(HTTP <status>)` appended when a status is known, so the
 *    screenshot in the support ticket carries the one fact a developer needs.
 *
 * Pure on purpose: it works in an interceptor, in a logger and anywhere outside
 * the React tree. {@link useDescribeApiError} is the same funnel with the
 * sentences resolved through `I18nProvider`.
 *
 * @example
 * try {
 *     await api.post("/orders", order);
 * } catch (error) {
 *     toast(describeApiError(error, "Não foi possível salvar o pedido"));
 * }
 *
 * @example
 * try {
 *     await api.post(`/services/${serviceId}/candidates`);
 * } catch (error) {
 *     toast(
 *         describeApiError(error, "Não foi possível se candidatar", {
 *             codes: {
 *                 SERVICE_FULL: "Este serviço atingiu o limite de vagas.",
 *                 CANDIDATE_ALREADY_EXISTS: "Você já se candidatou a este serviço.",
 *             },
 *             useDetail: false,
 *         }),
 *     );
 * }
 *
 * @param error - The caught value, of any shape.
 * @param fallback - What to say when the error carries nothing better.
 * @param options - A `codes` catalog, `useDetail`, and overrides for the fixed
 *     sentences.
 * @returns A sentence to show the user, or `""` when `error` is an abort and
 *     there is nothing to show.
 */
export function describeApiError(
    error: unknown,
    fallback: string,
    options?: DescribeApiErrorOptions,
): string {
    if (isAbortLikeError(error)) return "";
    const offline = options?.offline ?? DEFAULT_API_ERROR_STRINGS.offline;

    if (isApiError(error)) {
        const mapped = error.code === undefined ? undefined : options?.codes?.[error.code];
        if (mapped !== undefined) return mapped;
        const byStatus = options?.statuses?.[error.status];
        if (byStatus !== undefined) return byStatus;
        if (error.status === 0) return offline;
        const detail = error.detail.trim();
        if (error.fields && Object.keys(error.fields).length > 0) {
            if (
                options?.useDetail !== false &&
                singleFieldSentence(error.fields, detail, error.status)
            ) {
                return detail;
            }
            return options?.validation ?? DEFAULT_API_ERROR_STRINGS.validation;
        }
        if (
            options?.useDetail !== false &&
            detail !== "" &&
            detail !== syntheticDetail(error.status)
        ) {
            return detail;
        }
        return `${fallback} (HTTP ${error.status})`;
    }

    if (browserIsOffline()) return offline;

    return fallback;
}
