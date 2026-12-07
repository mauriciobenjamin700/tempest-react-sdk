import type { ApiError } from "./types";

/**
 * Error thrown by {@link createApiClient} / {@link uploadWithProgress} on a
 * non-2xx response. Mirrors the Tempest FastAPI SDK error envelope
 * (`{ detail, code, details.request_id }`) so callers get a typed `code` and a
 * `requestId` for log correlation, while still being a real `Error` (stack
 * trace, `instanceof Error`).
 *
 * @example
 * try {
 *     await api.post("/users", { body });
 * } catch (err) {
 *     if (isApiError(err) && err.code === "EMAIL_TAKEN") {
 *         showFieldError("email", err.detail);
 *     }
 * }
 */
export class TempestApiError extends Error implements ApiError {
    readonly status: number;
    readonly detail: string;
    readonly code?: string;
    readonly requestId?: string;
    readonly fields?: Record<string, string>;
    readonly body?: unknown;

    constructor(init: ApiError) {
        super(init.detail);
        this.name = "TempestApiError";
        this.status = init.status;
        this.detail = init.detail;
        this.code = init.code;
        this.requestId = init.requestId;
        this.fields = init.fields;
        this.body = init.body;
    }
}

/**
 * Thrown when the session that started an operation is no longer the current
 * one by the time it settles: a `refresh` hook (rethrown by
 * {@link createApiClient}), or a `createTempestAuth` `login()` whose session
 * was replaced while it waited on the previous session's teardown.
 *
 * A refresh is a network round trip, and the session can end or change hands
 * during it: the user signs out, or signs out and another account signs in. The
 * tokens that refresh brings back belong to the session that ended, so they are
 * discarded instead of installed, and the request that was waiting on them is
 * not replayed — replaying it would send it as whoever is signed in now.
 *
 * This is deliberately not an unauthorized outcome. The client does **not** call
 * `onUnauthorized` for it: that callback ends the session, and the current
 * session — possibly a different account that just signed in — did nothing
 * wrong. It is an abort, not a failure: {@link isAbortLikeError} recognises
 * it, {@link describeApiError} returns `""` for it, and the SDK's error sinks
 * (`ErrorState` with `error`, `AuthForm`, `DataTable` cell edits, an empty
 * `useToast()` message, `useErrorHandler`) render nothing (#895).
 *
 * @example
 * try {
 *     await api.get("/api/orders");
 * } catch (err) {
 *     if (isAbortLikeError(err)) return;
 *     throw err;
 * }
 */
export class SessionSupersededError extends Error {
    constructor() {
        super("A sessão mudou antes de a operação terminar.");
        this.name = "SessionSupersededError";
    }
}

/**
 * The `name` of every error that means "the operation was called off", not
 * "the operation failed": the platform's `AbortError`, and the SDK's two
 * session-change stops. Matched by name rather than `instanceof`, so a second
 * copy of the SDK in the bundle (ESM next to CJS) and a `DOMException` from
 * another realm are recognised too — and so this module does not import the
 * resumable upload just to name its error.
 */
const ABORT_LIKE_NAMES: ReadonlySet<string> = new Set([
    "AbortError",
    "SessionSupersededError",
    "ResumableUploadSupersededError",
]);

/**
 * Whether a caught value is an abort rather than a failure — something to drop
 * silently instead of showing to the person.
 *
 * Three cases qualify:
 *
 * - an `AbortError` (`DOMException` or any error with that `name`): the app
 *   aborted the request itself, through an `AbortController`, a query
 *   cancellation or `retry`/`uploadWithProgress` honouring a signal;
 * - {@link SessionSupersededError}: the session that started the operation
 *   ended before it settled (`auth.api`, `withSession`, `uploadWithProgress`);
 * - `ResumableUploadSupersededError`: the account changed, or the records were
 *   cleared, under a resumable upload.
 *
 * In every one the person either asked for the stop or is no longer the person
 * the operation was for, so an error message would be about nothing they did.
 * Before #895 each app had to remember this filter: `describeApiError` fell
 * through to the fallback ("Não foi possível salvar") for all three, and to the
 * offline sentence when the browser was offline.
 *
 * A `TimeoutError` does **not** qualify: a request abandoned by
 * `AbortSignal.timeout()` failed, and the person should hear about it. The
 * client's own `timeout` already rejects with a `TempestApiError` of status
 * `0`, which reads as the offline sentence.
 *
 * @example
 * try {
 *     await api.post("/orders", order);
 * } catch (error) {
 *     if (isAbortLikeError(error)) return;
 *     toast.error(describeApiError(error, "Não foi possível salvar o pedido"));
 * }
 *
 * @param error - The caught value, of any shape.
 * @returns `true` when `error` is an object whose `name` is `AbortError`,
 *     `SessionSupersededError` or `ResumableUploadSupersededError`.
 */
export function isAbortLikeError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const name: unknown = (error as { name?: unknown }).name;
    return typeof name === "string" && ABORT_LIKE_NAMES.has(name);
}

/**
 * Type guard for the {@link ApiError} shape. Matches both {@link TempestApiError}
 * instances and plain objects carrying `status` + `detail`.
 *
 * @param error - The unknown value (typically a caught error).
 * @returns Whether `error` conforms to the `ApiError` contract.
 */
export function isApiError(error: unknown): error is ApiError {
    return (
        typeof error === "object" &&
        error !== null &&
        typeof (error as ApiError).status === "number" &&
        typeof (error as ApiError).detail === "string"
    );
}

/**
 * Location prefixes FastAPI puts at the head of a validation error's `loc`,
 * naming the part of the request rather than the field. Dropped from the
 * rendered path, so `["body", "email"]` reads as `email`.
 */
const LOC_ROOTS: ReadonlySet<string> = new Set(["body", "query", "path", "header", "cookie"]);

/**
 * Render a FastAPI validation error's `loc` tuple as a dotted field path.
 *
 * @param loc - The raw `loc` value from one validation error entry.
 * @returns The dotted path (`"items.0.price"`), or undefined when `loc` carries
 *     nothing addressable.
 */
function formatLoc(loc: unknown): string | undefined {
    if (!Array.isArray(loc)) return undefined;
    const parts = loc
        .filter(
            (part): part is string | number => typeof part === "string" || typeof part === "number",
        )
        .filter((part, index) => !(index === 0 && LOC_ROOTS.has(String(part))));
    return parts.length > 0 ? parts.join(".") : undefined;
}

/**
 * How deep {@link normalizeDetail} follows a nested `detail` before giving up.
 *
 * A real envelope needs two or three levels: the list, an entry, the entry's
 * own `detail`. The cap exists because the body is untrusted input arriving on
 * the error path — a response nesting `{"detail":{"detail":…}}` twenty thousand
 * deep (a 220 KB body) overflowed the stack, and a `RangeError` thrown while
 * *building* the error is worse than the error: the caller's `catch` stops
 * receiving a `TempestApiError`, so `isApiError` is false, `describeApiError`
 * has nothing to read and the `401` handling never runs.
 */
const MAX_DETAIL_DEPTH = 4;

/**
 * Pull field-level messages out of a validation `detail` **list**.
 *
 * FastAPI's `422` body is `detail: [{ loc, msg, type }]`, which is exactly what
 * a form needs and exactly what the flattened `detail` string destroys. Only the
 * top level is read: a validation error names one field per entry, and following
 * nesting here would invent paths the backend never sent.
 *
 * This is one of two ways a body names a field — see {@link collectFields}, which
 * is the entry point and falls back to the singular keys when the list names
 * nothing addressable.
 *
 * @param raw - The `detail` value from the error body.
 * @returns Field path to message, or undefined when the body is not a
 *     validation list (or carries no entry naming a field).
 */
function collectListFields(raw: unknown): Record<string, string> | undefined {
    if (!Array.isArray(raw)) return undefined;

    const fields: Record<string, string> = {};
    for (const entry of raw) {
        if (typeof entry !== "object" || entry === null) continue;
        const record = entry as Record<string, unknown>;
        const field = formatLoc(record.loc);
        if (field === undefined || field in fields) continue;
        const message = normalizeDetail(record.msg) ?? normalizeDetail(record.message);
        if (message === undefined) continue;
        fields[field] = message;
    }

    return Object.keys(fields).length > 0 ? fields : undefined;
}

/**
 * Narrow a value to a plain object — a record, and not an array.
 *
 * Arrays are excluded because `typeof [] === "object"` while a list means
 * something else entirely here: FastAPI's `detail` list is read by
 * {@link collectListFields}, and reading `.field` off it would only ever be
 * undefined.
 *
 * @param value - The candidate value from the error body.
 * @returns The value as a record, or undefined when it is not a plain object.
 */
function plainRecord(value: unknown): Record<string, unknown> | undefined {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined;
}

/**
 * Read the field a **singular** error envelope names.
 *
 * A backend built on `tempest-fastapi-sdk` never answers with FastAPI's `detail`
 * list once it owns the handler: it names the guilty field in a key beside the
 * message. Three shapes are seen in the wild, and they are read inner-out:
 *
 * 1. `detail.field` — the field sits in the same object as the message it
 *    describes (`{ detail: { detail: "Cidade não encontrada…", field: "city" } }`),
 *    so it is the least ambiguous claim about which message belongs to which input.
 * 2. `field` at the top level — a flattened `RequestValidationError`
 *    (`{ detail: "Value error, … for field 'phone' in 'body'", field: "phone" }`)
 *    makes the same claim one level out.
 * 3. `details.field` — `details` is the envelope's free-form context bag, not a
 *    validation channel, and its `field` may be about something no input on screen
 *    carries (an unknown sort column, say). It answers last for exactly that reason.
 *
 * `location` (`"body -> phone"`) is deliberately not parsed: it renders the same
 * path `field` already names, no observed envelope sends it without `field`, and
 * splitting an arrow-separated string would invent a path the backend never sent.
 *
 * @param body - The parsed error body, or null when it was not an object.
 * @returns The field name, or undefined when none of the three keys carried a
 *     non-empty string — anything else is not usable as a key on `fields`.
 */
function namedField(body: Record<string, unknown> | null): string | undefined {
    if (body === null) return undefined;
    const candidates: readonly unknown[] = [
        plainRecord(body.detail)?.field,
        body.field,
        plainRecord(body.details)?.field,
    ];
    for (const candidate of candidates) {
        if (typeof candidate === "string" && candidate !== "") return candidate;
    }
    return undefined;
}

/**
 * Drop the machine-readable tail a `tempest-fastapi-sdk` backend appends.
 *
 * That backend flattens a field error into
 * `"CPF ou CNPJ inválido for field 'cpf_cnpj' in 'body'"` — a finished sentence
 * in the app's language with an English clause glued to the end. The clause
 * carries nothing new: the same two values arrive as `field` and `location` on
 * the envelope, which is where `ApiError.fields` reads them from. Left in, it
 * reaches the user, and every consuming app grew its own regex to shave it off.
 *
 * The trim only fires when the field the tail names is the field the envelope
 * resolved to. That is what keeps it from deleting text it cannot account for:
 * a tail naming some other field is either a different envelope shape or a
 * sentence that genuinely reads that way, and both are left alone.
 *
 * @param message - The readable message, or undefined when the body had none.
 * @param field - The field name {@link namedField} resolved, if any.
 * @returns The message without the tail, or the message unchanged.
 */
function trimFieldSuffix(
    message: string | undefined,
    field: string | undefined,
): string | undefined {
    if (message === undefined || field === undefined) return message;
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const trimmed = message
        .replace(new RegExp(`\\s+for field '${escaped}'(?:\\s+in\\s+'[^']*')?\\.?\\s*$`), "")
        .trim();
    return trimmed === "" ? message : trimmed;
}

/**
 * Index the body's field-level messages, whichever envelope carried them.
 *
 * The single entry point behind `ApiError.fields`, and it applies two rules the
 * tests pin:
 *
 * - FastAPI's `detail` list wins whenever it names at least one addressable
 *   field. A plain FastAPI app still answers a schema-level `422` with that list
 *   even on a `tempest-fastapi-sdk` backend, so it stays authoritative.
 * - A named field with no readable message produces nothing. The only string
 *   left at that point is the synthetic `Erro <status>`, and `{ phone: "Erro 422" }`
 *   on an input is noise rather than an error message.
 *
 * @param body - The parsed error body, or null when it was not an object.
 * @param message - The readable message the same body produced, before the
 *     synthetic fallback — the string that also becomes `ApiError.detail`.
 * @returns Field name to message, or undefined when nothing named a field.
 */
function collectFields(
    body: Record<string, unknown> | null,
    message: string | undefined,
): Record<string, string> | undefined {
    const listed = collectListFields(body?.detail);
    if (listed !== undefined) return listed;
    const field = namedField(body);
    if (field === undefined || message === undefined) return undefined;
    return { [field]: message };
}

/**
 * Collapse a backend `detail` of any shape into a single readable line.
 *
 * FastAPI answers a `422` with `detail` as a **list** of
 * `{ loc, msg, type }` entries, not a string. Passing that through `String()`
 * yields `"[object Object]"` — an error message that tells the user nothing and
 * hides which field failed. Each entry becomes `"<field>: <msg>"` and the
 * entries are joined with `"; "`; a nested object is read through its
 * `msg`/`message`/`detail` string.
 *
 * @param raw - The `detail` (or `message`) value from the error body.
 * @param depth - Current nesting level. Past {@link MAX_DETAIL_DEPTH} the value
 *     is treated as unreadable instead of followed further.
 * @returns The rendered message, or undefined when nothing readable is there —
 *     letting the caller fall back to the synthetic `Erro <status>`.
 */
function normalizeDetail(raw: unknown, depth: number = 0): string | undefined {
    if (raw === null || raw === undefined) return undefined;
    if (typeof raw === "string") return raw === "" ? undefined : raw;
    if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
    if (depth >= MAX_DETAIL_DEPTH) return undefined;

    if (Array.isArray(raw)) {
        const lines = raw
            .map((entry) => {
                const message = normalizeDetail(entry, depth + 1);
                if (message === undefined) return undefined;
                const field =
                    typeof entry === "object" && entry !== null
                        ? formatLoc((entry as Record<string, unknown>).loc)
                        : undefined;
                return field === undefined ? message : `${field}: ${message}`;
            })
            .filter((line): line is string => line !== undefined);
        return lines.length > 0 ? lines.join("; ") : undefined;
    }

    if (typeof raw === "object") {
        const entry = raw as Record<string, unknown>;
        return (
            normalizeDetail(entry.msg, depth + 1) ??
            normalizeDetail(entry.message, depth + 1) ??
            normalizeDetail(entry.detail, depth + 1)
        );
    }

    return undefined;
}

/**
 * Statuses worth a second attempt, as a set for the sub-500 cases.
 *
 * A network failure (status `0`), a request timeout, a too-early replay, and a
 * rate limit — which usually carries the `Retry-After` the backoff honours.
 * Everything else below 500 is the server refusing on purpose.
 */
const RETRIABLE_STATUSES: ReadonlySet<number> = new Set([0, 408, 425, 429]);

/**
 * Whether an HTTP status describes a condition a replay can plausibly fix.
 *
 * The single owner of that decision. It used to be spelled out in three places —
 * the client's own policy, the react-query default and the bare `retry()` helper
 * — and they had already drifted: the query default was missing `425`, so the
 * same `425 Too Early` was replayed through `createApiClient({ retry: true })`
 * and not replayed through `useQuery`. Same app, same error, two behaviours, and
 * no test caught it because each file asserted against its own copy.
 *
 * Deliberately about the status and nothing else. Whether a *non*-API error is
 * worth replaying, and whether the request's method may be replayed at all, are
 * the caller's calls: {@link createApiClient} refuses a non-idempotent method,
 * while a bare `retry()` has no method to inspect.
 *
 * @example
 * await api.get("/report", {
 *     retry: { shouldRetry: (error) => isApiError(error) && isRetriableStatus(error.status) },
 * });
 *
 * @param status - The HTTP status, where `0` means the request never landed.
 * @returns Whether a retry is worth attempting.
 */
export function isRetriableStatus(status: number): boolean {
    return RETRIABLE_STATUSES.has(status) || status >= 500;
}

/**
 * Detail text synthesised when a response body carries none.
 *
 * Exported because {@link describeApiError} has to recognise it: a detail the
 * server never sent says strictly less than the caller's own fallback, so the
 * funnel drops it. Comparing against a copied literal would silently stop
 * matching the day this sentence is reworded — no type error, no failing test.
 *
 * @param status - The HTTP status of the error.
 * @returns The synthetic detail for that status.
 */
export function syntheticDetail(status: number): string {
    return `Erro ${status}`;
}

/**
 * Parse an error body + response into the Tempest {@link ApiError} envelope.
 *
 * Reads `detail`/`message`, the programmatic `code`, and the correlation id
 * from `details.request_id` (falling back to the `X-Request-ID` header, then
 * the id the client sent).
 *
 * A `422` from FastAPI carries `detail` as a list of `{ loc, msg, type }`
 * entries, so it is flattened to `"<field>: <msg>; <field>: <msg>"` instead of
 * being stringified into `"[object Object]"`, and the same entries are indexed
 * on `fields` (`{ email: "Field required" }`) for a form to consume without
 * parsing that line back apart. The untouched body stays on `body`.
 *
 * A backend that owns its handlers — every `tempest-fastapi-sdk` app — sends no
 * such list, and names the field in a key instead:
 *
 * ```json
 * { "detail": "Value error, … for field 'phone' in 'body'", "field": "phone" }
 * { "detail": { "detail": "Cidade não encontrada…", "field": "city" },
 *   "code": "VALIDATION_ERROR", "details": { "field": "city" } }
 * ```
 *
 * Those are indexed too, keyed by the field the backend named and valued with the
 * same sentence that becomes `detail`. Precedence is the list first, then
 * `detail.field`, `field`, `details.field` — see {@link collectFields}.
 *
 * A flattened `detail` from the list is developer-facing: it carries the
 * backend's field paths and the validator's own wording. `describeApiError` knows
 * not to show it to a person when `fields` is set — which now also covers a
 * business error that named a field, whose `detail` was a finished sentence. That
 * sentence is not lost: it is on `fields`, attached to the input that failed.
 *
 * @param status - HTTP status code.
 * @param body - The parsed error body (object, string, or null).
 * @param headers - The response headers (for the `X-Request-ID` fallback).
 * @param sentRequestId - The id the client sent on the request, if any.
 * @returns A fully-populated `ApiError`.
 *
 * @tempest-limits param-count — the arguments are the response as it arrives
 * (`status`, `body`, `headers`) plus the id the request was sent with, and they are
 * passed at exactly three places, all of them a client's response path
 * (`createApiClient`, `uploadWithProgress`, `createResumableUpload`). Wrapping them
 * in an options object would name each argument twice at every call site to say
 * nothing new.
 */
export function buildApiError(
    status: number,
    body: unknown,
    headers?: Headers | { get(name: string): string | null },
    sentRequestId?: string,
): ApiError {
    const obj =
        typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
    const message = trimFieldSuffix(
        normalizeDetail(obj?.detail) ?? normalizeDetail(obj?.message),
        namedField(obj),
    );
    const detail = message ?? syntheticDetail(status);
    const code = typeof obj?.code === "string" ? obj.code : undefined;
    const details =
        typeof obj?.details === "object" && obj.details !== null
            ? (obj.details as Record<string, unknown>)
            : null;
    const requestId =
        (typeof details?.request_id === "string" ? details.request_id : undefined) ??
        headers?.get("X-Request-ID") ??
        sentRequestId ??
        undefined;

    return {
        status,
        detail,
        code,
        requestId: requestId ?? undefined,
        retryAfter: parseRetryAfter(headers?.get("Retry-After")),
        fields: collectFields(obj, message),
        body,
    };
}

/**
 * Parse a `Retry-After` header into seconds. Accepts a delta-seconds integer
 * (`"120"`) or an HTTP-date (`"Wed, 21 Oct 2015 07:28:00 GMT"`).
 *
 * @param value - The raw header value, or null.
 * @returns The delay in seconds (>= 0), or undefined when absent/unparseable.
 */
export function parseRetryAfter(value: string | null | undefined): number | undefined {
    if (!value) return undefined;
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    const when = Date.parse(trimmed);
    if (Number.isNaN(when)) return undefined;
    return Math.max(0, Math.round((when - Date.now()) / 1000));
}
