/**
 * @tempest-limits file-lines, function-lines — a resumable upload is one long-lived
 * state machine: chunk the file, negotiate the offset the server already has, upload
 * with retry and backoff, honour pause, resume and abort, and report progress
 * throughout. Every stage reads the same cursor and the same abort signal, and
 * createResumableUpload is the closure that owns them.
 */
import { sessionIdentityOf } from "@/auth/session-identity";
import { ownerFingerprint } from "@/utils/owner-fingerprint";
import { bytesToBase64 } from "@/utils/base64";
import { isDevBuild } from "@/utils/dev-mode";
import {
    isTrustedCredentialTarget,
    reportSuppressedCredential,
    resolveRequestUrl,
} from "./credential-scope";
import { csrfHeaders } from "./csrf";
import type { CsrfOptions } from "./csrf";
import { buildApiError, isApiError, isRetriableStatus, TempestApiError } from "./errors";
import { generateIdempotencyKey } from "./idempotency";
import { RESUMABLE_ERROR_MESSAGES } from "../i18n/messages/resumable-error";
import { sdkApiError } from "./sdk-error";
import { retry, type RetryOptions } from "./retry";

/** The tus protocol version this client speaks. */
export const TUS_VERSION = "1.0.0";

/** Default chunk size: 5 MiB, the size most tus servers are tuned for. */
export const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024;

/**
 * Thrown by `start()`/`resume()` when the run can no longer go on as the
 * account that started it.
 *
 * - `"principal"` — `getPrincipal` names someone else than when the run
 *   attached: the next chunk would carry the new account's token to the
 *   previous account's upload URL, and the record would be stamped for the
 *   wrong owner.
 * - `"cleared"` — `createLocalUploadStorage().clear()` ran for this storage's
 *   prefix (typically in `onSessionEnd`): writing the record back would undo
 *   the clear.
 *
 * Not a pause: the run cannot be resumed as the new account. The state moves
 * to `"error"`. Since 0.88.0 the check also runs when each answer arrives, so
 * an answer the previous account's request got back — a success, a refusal
 * with its error envelope — rejects with this error instead of reaching the
 * new account's continuation, and on `"principal"` the previous owner's record
 * is deleted (#642).
 *
 * For the screen it is an abort, not a failure: the person the upload was for
 * is gone. `isAbortLikeError` recognises it, `describeApiError` returns `""`
 * for it, and the SDK's error sinks render nothing (#895).
 */
export class ResumableUploadSupersededError extends Error {
    /** Why the run stopped. */
    readonly reason: "principal" | "cleared";

    /**
     * @param reason - Why the run stopped.
     */
    constructor(reason: "principal" | "cleared") {
        super(
            reason === "principal"
                ? "O usuário mudou durante o upload resumível."
                : "Os registros de upload resumível foram limpos durante o upload.",
        );
        this.name = "ResumableUploadSupersededError";
        this.reason = reason;
    }
}

/**
 * How many times `clear()` ran per local-storage prefix, so a run can tell its
 * record was cleared under it — even through another
 * `createLocalUploadStorage()` object with the same prefix, which is what an
 * `onSessionEnd` builds.
 */
const clearGenerations = new Map<string, number>();

/**
 * The clear generation reader of each storage built by
 * `createLocalUploadStorage`. A custom storage has none, and its runs only
 * stop on a principal change.
 */
const localGenerations = new WeakMap<ResumableUploadStorage, () => number>();

/**
 * Whether a stored value has the shape of a {@link ResumableUploadRecord}.
 *
 * `clear()` matches keys by prefix, and a prefix with no delimiter (`"app"`)
 * also matches an app's own keys (`"appSettings"`). Changing how keys are
 * built would orphan every record already stored under a custom prefix, so
 * `clear()` removes only values this storage could have written.
 *
 * @param raw - The stored string.
 * @returns Whether it parses as a record.
 */
function isUploadRecord(raw: string | null): boolean {
    if (!raw) return false;
    try {
        const value = JSON.parse(raw) as Partial<ResumableUploadRecord> | null;
        return (
            typeof value === "object" &&
            value !== null &&
            typeof value.url === "string" &&
            typeof value.offset === "number" &&
            typeof value.size === "number" &&
            typeof value.idempotencyKey === "string"
        );
    } catch {
        return false;
    }
}

/**
 * Where a resumable upload is.
 *
 * `"paused"` and `"aborted"` are both "not running", but only `"paused"` keeps the
 * persisted offset — `abort({ discard: true })` throws it away.
 */
export type ResumableUploadState =
    "idle" | "creating" | "uploading" | "paused" | "done" | "error" | "aborted";

/** Byte-level progress for a resumable upload. */
export interface ResumableUploadProgress {
    /** Bytes the server holds, including anything a resume skipped. */
    loaded: number;
    /** Total size of the file. */
    total: number;
    /** `loaded / total`, between 0 and 1. */
    fraction: number;
    /** Bytes already on the server when this run started. `0` on a fresh upload. */
    resumedFrom: number;
}

/** What has to survive a page reload for a resume to be possible. */
export interface ResumableUploadRecord {
    /** Upload URL the creation POST returned, absolute. */
    url: string;
    /** Last offset the server confirmed. */
    offset: number;
    /** File size, so a different file under the same key is not resumed into. */
    size: number;
    /** Idempotency key of the creation request, reused if creation is retried. */
    idempotencyKey: string;
    /** Epoch ms of the last write, so an app can sweep stale records. */
    updatedAt: number;
    /**
     * One-way fingerprint of the principal that created the upload (`"p:<hex>"`)
     * or, without {@link ResumableUploadOptions.getPrincipal}, of the bearer
     * token of its last write (`"t:<hex>"`, since 0.82.0); `null` for an
     * anonymous one. Absent when the upload ran with neither getter, and on
     * records written before 0.78.0.
     */
    owner?: string | null;
}

/**
 * Persistence for resume state. Sync or async — both are awaited.
 *
 * Implement it over anything: the default is `localStorage`, and
 * `createOfflineStore` from `@/offline` slots in when you already have a Dexie
 * database open.
 */
export interface ResumableUploadStorage {
    /** Read the record for `key`, or `null`. */
    get(key: string): Promise<ResumableUploadRecord | null> | ResumableUploadRecord | null;
    /** Write the record for `key`. */
    set(key: string, record: ResumableUploadRecord): Promise<void> | void;
    /** Forget the record for `key`. */
    delete(key: string): Promise<void> | void;
    /**
     * Forget the record for `key` only when `matches` accepts the record
     * stored there now, reading and deleting in one step.
     *
     * Optional. The upload calls it to forget the record of a run whose account
     * is gone, and the record must still be that run's: another account may
     * have written its own under the same key (the file fingerprint). Without
     * it, the upload falls back to `get` and then `delete`, and an
     * asynchronous storage (IndexedDB, a network store) can take a write
     * between the two — the next account's record is deleted and its upload
     * starts over (security audit run-16 §6, #657). Implement it inside one
     * transaction; the default `localStorage` storage has it, and being
     * synchronous it needs nothing else.
     *
     * @param key - The record's key.
     * @param matches - Whether the record stored now is the one to forget.
     */
    deleteIf?(
        key: string,
        matches: (record: ResumableUploadRecord) => boolean,
    ): Promise<void> | void;
}

/**
 * The default `localStorage` storage, which can also forget every record it
 * holds.
 */
export interface LocalUploadStorage extends ResumableUploadStorage {
    /**
     * Forget every record under this storage's prefix — the call for
     * `onSessionEnd`, so the next account on the browser does not find the
     * previous one's upload URLs. Synchronous; a no-op without `localStorage`.
     *
     * Only values shaped like a record are removed, so a prefix without a
     * delimiter does not take the app's own keys with it. A run still going on
     * this prefix stops before its next chunk with
     * {@link ResumableUploadSupersededError} (`"cleared"`) instead of writing
     * its record back.
     */
    clear(): void;
}

/** Options for {@link createResumableUpload}. */
export interface ResumableUploadOptions {
    /** tus creation endpoint, e.g. `"/api/uploads"`. */
    endpoint: string;
    /** The bytes to upload. A `File` also supplies the default resume key. */
    file: Blob | File;
    /** Bytes per `PATCH`. Default {@link DEFAULT_CHUNK_SIZE}. */
    chunkSize?: number;
    /** Sent as `Upload-Metadata` (base64-encoded values), e.g. `{ filename }`. */
    metadata?: Record<string, string>;
    /**
     * Extra headers on every request inside the credential scope — the
     * `endpoint`'s origin plus {@link trustedOrigins}. A `Location` on another
     * host gets only the tus headers, never these (since 0.82.0).
     *
     * A request that carries them never follows a redirect (since 0.83.0): it
     * goes out over `fetch` with `redirect: "manual"`, and a redirect rejects
     * with a `TempestApiError` of `code: "REDIRECT_REFUSED"`. An
     * `XMLHttpRequest` follows every redirect, and these headers went with it
     * to the other origin (#564). The cost: `fetch` reports no upload
     * progress, so `onProgress` then ticks once per confirmed chunk — lower
     * `chunkSize` for a finer bar, or send the credential through `getToken`,
     * which keeps the `XMLHttpRequest` (the browser strips `Authorization` on
     * a cross-origin redirect).
     */
    headers?: Record<string, string>;
    /** Returns the current bearer token, read before each request. */
    getToken?: () => string | null | undefined;
    /**
     * Who is signed in — a user id, or `null`/`undefined` for nobody — read when
     * `start()`/`resume()` attaches to the upload. The same getter the error
     * reporter and `provideBackgroundSyncCredentials` take.
     *
     * The resume record is stamped with a one-way fingerprint of it, and a
     * record stamped by anyone else — another user, nobody, or no stamp at all
     * — is deleted instead of resumed: its upload URL is not probed, and its
     * `Idempotency-Key` is never replayed (#479).
     *
     * Without it, since 0.82.0 the record is bound to a fingerprint of the
     * `getToken` token instead, so another account's record is still never
     * adopted (#528) — but a token rotates: a reload after a refresh that no
     * chunk landed under starts the upload over. Pass `getPrincipal` to keep
     * resuming across refreshes, and always with a cookie session, where there
     * is no token to bind to and the record stays unbound.
     *
     * `getToken: auth.getToken` — the getter of `createTempestAuth` itself, not
     * an arrow around it — binds to that preset's session instead, as if
     * `getPrincipal: auth.sessionKey` were passed: the record survives token
     * rotation, a switch of account stops the run, and a new `login()`, even
     * into the same account, starts over.
     *
     * It is read again before every chunk and every record write: when it
     * names someone else mid-run, the run stops with
     * {@link ResumableUploadSupersededError} (`"principal"`) before the new
     * account's token reaches the previous one's upload URL. Without it,
     * `createLocalUploadStorage().clear()` from `onSessionEnd` stops the runs in
     * flight and, since 0.84.0, makes a paused handle start over with a fresh
     * `Idempotency-Key`; with a custom `storage`, call `abort()` on the uploads
     * in progress there instead. A development build warns once per getter
     * when `getToken` is given without it and is not the preset's own (#657).
     */
    getPrincipal?: () => string | number | null | undefined;
    /**
     * Origins besides `endpoint`'s that may receive the `getToken` credential.
     *
     * Since 0.66.0 the bearer token is scoped to the origin of `endpoint`, and
     * the creation response's `Location` no longer decides where it goes. A
     * server that hands the upload to object storage on another host still
     * works — the `PATCH` requests simply carry no `Authorization`, which is
     * what a presigned storage URL expects anyway.
     *
     * List the storage origin here when it does need the API's token.
     */
    trustedOrigins?: readonly string[];
    /** Send cookies. Default `false`. */
    withCredentials?: boolean;
    /**
     * Send a CSRF token on the creation `POST`, every chunk `PATCH` and the
     * discarding `DELETE` — never on the offset `HEAD`. Off by default; `true`
     * reads the `csrf_token` cookie into `X-CSRF-Token`, as `createApiClient`
     * does.
     *
     * Scoped like the bearer token, to `endpoint`'s origin plus
     * {@link trustedOrigins}: a `Location` pointing at object storage on
     * another host gets neither.
     */
    csrf?: boolean | CsrfOptions;
    /**
     * Resume key. Defaults to a fingerprint of endpoint + file name/size/mtime, so
     * picking the same file after a reload resumes instead of restarting.
     */
    key?: string;
    /**
     * Where to persist resume state. Defaults to `localStorage`. Pass `null` to
     * disable persistence — resume then only survives a network blip, not a reload.
     */
    storage?: ResumableUploadStorage | null;
    /** Backoff for a failed chunk. Forwarded to `retry`. Default 5 attempts. */
    retry?: RetryOptions;
    /** Called on every upload-progress tick and after every confirmed chunk. */
    onProgress?: (progress: ResumableUploadProgress) => void;
    /** Called whenever {@link ResumableUpload.state} changes. */
    onStateChange?: (state: ResumableUploadState) => void;
}

/** What a finished upload resolves with. */
export interface ResumableUploadResult {
    /** The tus upload URL — hand this to your API to link the stored file. */
    url: string;
    /** Total bytes uploaded. */
    size: number;
}

/** A resumable upload in progress. Build one with {@link createResumableUpload}. */
export interface ResumableUpload {
    /**
     * Create (or re-attach to) the upload and push chunks until it is complete.
     *
     * Resolves `null` when the run stopped because of `pause()` or `abort()` —
     * neither is a failure. Rejects with a `TempestApiError` when the server
     * refused and the retries ran out.
     */
    start(): Promise<ResumableUploadResult | null>;
    /** Stop after the in-flight chunk is dropped, keeping the resume point. */
    pause(): void;
    /** Continue from the server's offset. Same resolution contract as `start`. */
    resume(): Promise<ResumableUploadResult | null>;
    /**
     * Stop for good.
     *
     * A later `start()`/`resume()` on the same handle attaches as a new handle
     * would (since 0.83.0): it resumes the stored record only when the current
     * owner stamped it, and otherwise creates a new upload with a fresh
     * `Idempotency-Key`. Until then a token-bound handle resumed its own upload
     * with whatever token was current — after an account switch, the next
     * account's (#561).
     *
     * Without `discard` the persisted record stays for a later resume — unless
     * the account that attached the run is gone (the principal changed or the
     * storage was cleared): then the record this run wrote is forgotten, as a
     * supersession does, since nobody can resume it and it holds the previous
     * account's upload URL and `Idempotency-Key` (#657). A record another
     * account wrote under the same key stays.
     *
     * With `discard`, a handle that has run forgets only the record carrying
     * its own `Idempotency-Key`, so a record another account wrote under the
     * same key stays even when the handle cannot see the switch (#684).
     *
     * @param options - `discard: true` also sends `DELETE` (tus termination) and
     *   forgets the persisted record, so the next `start()` uploads from zero.
     */
    abort(options?: { discard?: boolean }): Promise<void>;
    /** Current state. */
    readonly state: ResumableUploadState;
    /** Bytes the server has confirmed. */
    readonly offset: number;
    /** The upload URL, once creation succeeded. */
    readonly url: string | null;
    /** The resume key in use. */
    readonly key: string;
}

interface RawResponse {
    status: number;
    text: string;
    header(name: string): string | null;
}

/**
 * Encode a string as standard base64 (padded), UTF-8 first.
 *
 * `Upload-Metadata` carries base64 values precisely so a filename with accents
 * survives an HTTP header, so the UTF-8 step is not optional: `btoa` alone throws
 * on any code point above U+00FF. Only that step is specific here — the
 * bytes-to-text half is {@link bytesToBase64}.
 *
 * @param value - Text to encode.
 * @returns Padded base64.
 */
function base64Utf8(value: string): string {
    return bytesToBase64(new TextEncoder().encode(value));
}

/**
 * Build the `Upload-Metadata` header value: comma-separated `key base64(value)`.
 *
 * @param metadata - Plain string map.
 * @returns The header value, or `null` when there is nothing to send.
 */
function encodeMetadata(metadata: Record<string, string> | undefined): string | null {
    if (!metadata) return null;
    const parts = Object.entries(metadata).map(([name, value]) => `${name} ${base64Utf8(value)}`);
    return parts.length > 0 ? parts.join(",") : null;
}

/**
 * A stable-enough identity for a file, used as the default resume key.
 *
 * Name + size + last-modified is what the tus reference clients fingerprint on:
 * it is cheap (hashing the bytes of a 400 MB recording is not) and it changes
 * whenever the file does, which is the property that matters — resuming into the
 * wrong file would corrupt it silently.
 *
 * @param endpoint - Creation endpoint, so the same file to two servers is two uploads.
 * @param file - The blob or file being uploaded.
 * @returns A key safe to use in `localStorage`.
 */
export function uploadFingerprint(endpoint: string, file: Blob | File): string {
    const named = file as File;
    const name = typeof named.name === "string" ? named.name : "blob";
    const modified = typeof named.lastModified === "number" ? named.lastModified : 0;
    return `${endpoint}|${name}|${file.size}|${file.type}|${modified}`;
}

/** The `getToken` getters already warned about, so each warns once. */
const warnedUnbound = new WeakSet<object>();

/**
 * Warn, in a development build and once per getter, that a resumable upload
 * with a `getToken` token is bound to the token alone: no `getPrincipal`, and
 * the getter is not the one `createTempestAuth` returned.
 *
 * Bound to the token, the run cannot tell a refresh from another account's
 * sign-in: it keeps going under the next account's token unless `abort()` or
 * `createLocalUploadStorage().clear()` runs at the end of the session, and a
 * reload after a rotation starts over. The docs said so, and nothing told the
 * developer who wrote `() => auth.getToken()` (security audit run-16 §6,
 * #657).
 *
 * @param getToken - The getter the upload was given.
 */
function warnTokenBound(getToken: () => string | null | undefined): void {
    if (!isDevBuild() || warnedUnbound.has(getToken)) return;
    warnedUnbound.add(getToken);
    console.warn(
        "[tempest-react-sdk/http] createResumableUpload() with a `getToken` that is not " +
            "createTempestAuth's own getter and no `getPrincipal`: the upload is bound to the " +
            "token, not to the session, so an account switch mid-run is not detected unless " +
            "abort() or clear() runs at session end. Pass `getToken: auth.getToken` or " +
            "`getPrincipal: () => currentUserId`.",
    );
}

/**
 * `localStorage`-backed resume storage — the default.
 *
 * `localStorage` and not IndexedDB on purpose. The record is four fields and a
 * URL; the requirement is only that it survives a reload, and pulling Dexie in for
 * that would put an IndexedDB dependency in the bundle of every app that uploads a
 * file. Apps that already have `createOfflineStore` open can pass their own
 * {@link ResumableUploadStorage} instead.
 *
 * `clear()` forgets every record under the prefix. Call it from
 * `onSessionEnd`: a record outlives the session that wrote it, and only
 * completing the upload or `abort({ discard: true })` removes it otherwise.
 * It also ends every handle built over a storage with the same prefix: a run
 * in flight stops with {@link ResumableUploadSupersededError} (`"cleared"`),
 * and a paused one's next `resume()` starts a new upload with a fresh
 * `Idempotency-Key` (since 0.84.0, #528).
 *
 * @param prefix - Key prefix. Default `"tempest-upload:"`.
 * @returns A storage that no-ops when `localStorage` is unavailable.
 */
export function createLocalUploadStorage(prefix = "tempest-upload:"): LocalUploadStorage {
    function backend(): Storage | null {
        try {
            return typeof localStorage === "undefined" ? null : localStorage;
        } catch {
            return null;
        }
    }

    const storage: LocalUploadStorage = {
        get(key) {
            const raw = backend()?.getItem(prefix + key);
            if (!raw) return null;
            try {
                return JSON.parse(raw) as ResumableUploadRecord;
            } catch {
                return null;
            }
        },
        set(key, record) {
            backend()?.setItem(prefix + key, JSON.stringify(record));
        },
        delete(key) {
            backend()?.removeItem(prefix + key);
        },
        deleteIf(key, matches) {
            const current = storage.get(key) as ResumableUploadRecord | null;
            if (current && matches(current)) storage.delete(key);
        },
        clear() {
            clearGenerations.set(prefix, (clearGenerations.get(prefix) ?? 0) + 1);
            const store = backend();
            if (!store) return;
            const owned: string[] = [];
            for (let index = 0; index < store.length; index += 1) {
                const name = store.key(index);
                if (name?.startsWith(prefix) && isUploadRecord(store.getItem(name))) {
                    owned.push(name);
                }
            }
            for (const name of owned) store.removeItem(name);
        },
    };
    localGenerations.set(storage, () => clearGenerations.get(prefix) ?? 0);
    return storage;
}

/** Something a run can cancel: the open `XMLHttpRequest`, or a `fetch`'s controller. */
interface InFlightRequest {
    abort(): void;
}

/** One tus request, as the transports take it. */
interface TusRequest {
    method: "POST" | "HEAD" | "PATCH" | "DELETE";
    url: string;
    headers: Record<string, string>;
    body?: Blob;
    withCredentials: boolean;
    onProgress?: (loaded: number) => void;
    register: (request: InFlightRequest) => void;
    /**
     * Refuse a redirect instead of following it — set when the request carries
     * the static `headers`, see {@link sendRequest}.
     */
    holdRedirects: boolean;
}

/**
 * The `code` of the {@link TempestApiError} a request carrying the static
 * `headers` rejects with when the server answers it with a redirect — the same
 * code `createApiClient` uses for the same refusal (#554). Never retried:
 * replaying gets the same redirect back.
 */
const UPLOAD_REDIRECT_REFUSED = "REDIRECT_REFUSED";

/**
 * The `code` of the {@link TempestApiError} a chunk rejects with when the
 * server confirms the `PATCH` (`200`/`204`) but its `Upload-Offset` did not
 * move past the offset the chunk was written at (#569).
 *
 * tus 1.0.0 says the new offset "MUST be the sum of the offset before the
 * `PATCH` request and the number of bytes received", so a confirmed write
 * that reports the same offset (or a smaller one) is a protocol violation —
 * the shape a redirect produces when it turns the chunk into a body-less
 * `GET` answered `200`, or a proxy that drops the body. Until 0.83.0 the
 * chunk loop took that answer as success and wrote the same bytes again,
 * forever: measured during #568, more than 1500 requests in 4 s, even with
 * `retries: 0`, because every iteration of the loop got a fresh retry budget
 * and none of them ever failed.
 *
 * It is counted as a chunk failure, not refused outright: the next attempt
 * re-reads the offset with `HEAD` first (the server may have stored the bytes
 * and only reported badly), and the run rejects once the `retries` budget is
 * spent — `retries: 0` sends one `PATCH`. That is the same budget rule the
 * reference client (`tus-js-client`) applies, where only an offset that moved
 * refills the retry counter.
 */
const UPLOAD_OFFSET_STALLED = "UPLOAD_OFFSET_STALLED";

/**
 * Send one tus request.
 *
 * `XMLHttpRequest` rather than `fetch` for the same reason `uploadWithProgress`
 * uses it — `fetch` still cannot report upload progress in any browser — plus one
 * more: tus answers every write with the new `Upload-Offset` in a **response
 * header**, and `uploadWithProgress` only hands back a parsed body, so it could
 * not be reused here.
 *
 * Except when the request carries the static `headers` (#564). An
 * `XMLHttpRequest` always follows a redirect, and measured in Chrome 150 —
 * the packaged `createResumableUpload` against a server on `127.0.0.1:5340`
 * that answered `301`/`302`/`303`/`307`/`308` towards `localhost:5341` —
 * `X-Api-Key` reached the other origin on every one of them, on the creation
 * `POST` and on the chunk `PATCH`, along with the bytes; only `Authorization`
 * was stripped by the browser. Reading `responseURL` afterwards tells where
 * the request ended up, but by then the header is gone. So such a request goes
 * out over `fetch` with `redirect: "manual"`, and a redirect is refused, as in
 * `createApiClient`. The cost is the progress inside a chunk: `fetch` reports
 * none, so `onProgress` ticks once per confirmed chunk for those requests.
 *
 * @param init - The request.
 * @returns Status, raw text and a header reader.
 */
function sendRequest(init: TusRequest): Promise<RawResponse> {
    return init.holdRedirects ? sendWithoutRedirects(init) : sendOverXhr(init);
}

/**
 * Send one tus request over `fetch` with `redirect: "manual"`, refusing the
 * redirect it may be answered with, see {@link sendRequest}.
 *
 * A browser hands the stopped redirect back as an `opaqueredirect` with
 * status `0` (measured for #554); a server runtime hands back the real `3xx`.
 * Both are refused; `304` is a cache answer, not a redirect.
 *
 * @param init - The request.
 * @returns Status, raw text and a header reader.
 * @throws {TempestApiError} `code: "REDIRECT_REFUSED"` on a redirect, status
 *   `0` on a network failure.
 */
async function sendWithoutRedirects(init: TusRequest): Promise<RawResponse> {
    const controller = new AbortController();
    init.register(controller);
    let response: Response;
    try {
        response = await fetch(init.url, {
            method: init.method,
            headers: init.headers,
            body: init.body,
            credentials: init.withCredentials ? "include" : "same-origin",
            redirect: "manual",
            signal: controller.signal,
        });
    } catch {
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
        throw new TempestApiError({ status: 0, detail: "Falha de rede no upload resumível." });
    }
    if (
        response.type === "opaqueredirect" ||
        (response.status >= 300 && response.status < 400 && response.status !== 304)
    ) {
        throw sdkApiError(
            { status: response.status, code: UPLOAD_REDIRECT_REFUSED },
            RESUMABLE_ERROR_MESSAGES,
            "tempest.error.resumableRedirectRefused",
        );
    }
    const text = init.method === "HEAD" ? "" : await response.text();
    return { status: response.status, text, header: (name) => response.headers.get(name) };
}

/**
 * Send one tus request over `XMLHttpRequest`, which reports upload progress
 * and follows redirects, see {@link sendRequest}.
 *
 * @param init - The request.
 * @returns Status, raw text and a header reader.
 */
function sendOverXhr(init: TusRequest): Promise<RawResponse> {
    return new Promise<RawResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(init.method, init.url);
        xhr.withCredentials = init.withCredentials;
        for (const [name, value] of Object.entries(init.headers)) {
            xhr.setRequestHeader(name, value);
        }
        if (init.onProgress) {
            const report = init.onProgress;
            xhr.upload.onprogress = (event: ProgressEvent) => report(event.loaded);
        }
        xhr.onload = () =>
            resolve({
                status: xhr.status,
                text: xhr.responseText,
                header: (name) => xhr.getResponseHeader(name),
            });
        xhr.onerror = () =>
            reject(
                new TempestApiError({
                    status: 0,
                    detail: "Falha de rede no upload resumível.",
                }),
            );
        xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
        init.register(xhr);
        xhr.send(init.body);
    });
}

function parseOffset(response: RawResponse): number | null {
    const raw = response.header("Upload-Offset");
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Read an error body without assuming it is JSON.
 *
 * A tus proxy that rejects a chunk often answers with plain text or an HTML error
 * page, and `JSON.parse` throwing there would replace a useful status with a parse
 * error.
 *
 * @param text - Raw response text.
 * @returns The parsed object, the raw text, or `null` when the body was empty.
 */
function parseErrorBody(text: string): unknown {
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/**
 * The two statuses a chunk retry fixes that the shared policy cannot know about.
 *
 * `409` and `412` are the offset-divergence answers, and they are the entire
 * reason `resync` exists: the next attempt re-reads the server's offset with
 * `HEAD` and writes from there. They are 4xx refusals a replay genuinely fixes,
 * which is the one thing {@link isRetriableStatus} has no way to tell — from
 * outside this protocol they look like any other deliberate rejection.
 */
const RESYNCABLE_STATUSES: ReadonlySet<number> = new Set([409, 412]);

/**
 * Whether a chunk failure is worth another attempt.
 *
 * The default used to be `true` for everything, which cost five round trips
 * before surfacing an answer the first one already gave. Two groups matter here
 * and both are specific to the resume protocol:
 *
 * - **`409`/`412` retry**, even though the shared policy rejects 4xx: they mean
 *   "your offset is wrong", and `resync` is how the next attempt fixes it.
 * - **`404`/`410` do not**, even though a lost resource can look transient.
 *   `probe()` turns them into "O upload expirou no servidor. Comece de novo." and
 *   recreating the upload only happens in `ensureUpload`, at attach time — never
 *   inside the chunk loop. So a retry here re-runs `HEAD` against a resource that
 *   is gone, five times, and then reports the same thing with the backoff added
 *   on top.
 *
 * - **`UPLOAD_OFFSET_STALLED` retries**, though its status is a `2xx` the
 *   shared policy knows nothing about: the next attempt resyncs with `HEAD`,
 *   and the budget is what stops a server that keeps confirming nothing.
 *
 * Anything with no API shape still retries: a transport failure has no status to
 * judge, and losing a large upload to one dropped connection is the outcome this
 * whole module exists to avoid.
 *
 * @param error - Whatever the attempt threw.
 * @returns Whether the chunk loop should try again.
 */
function isRetriableChunkFailure(error: unknown): boolean {
    if (!isApiError(error)) return true;
    if (error.code === UPLOAD_REDIRECT_REFUSED) return false;
    if (error.code === UPLOAD_OFFSET_STALLED) return true;
    if (RESYNCABLE_STATUSES.has(error.status)) return true;
    return isRetriableStatus(error.status);
}

/**
 * Turn a refused tus response into a `TempestApiError`.
 *
 * The SDK's sentence is used unless the server sent a real error envelope,
 * because `buildApiError`'s own fallback (`"Erro 409"`) says nothing about which
 * step of the protocol broke — and that is the whole diagnostic value here. It
 * is built by `sdkApiError`, so `useDescribeApiError` shows it in the active
 * locale; a server envelope is the backend's own sentence and is left alone.
 *
 * @param response - The raw response that was not acceptable.
 * @param key - The SDK sentence to use when the body carries none.
 * @returns The error to throw.
 */
function failed(
    response: RawResponse,
    key: keyof (typeof RESUMABLE_ERROR_MESSAGES)["pt-BR"],
): TempestApiError {
    const body = parseErrorBody(response.text);
    const envelope = buildApiError(response.status, body, { get: response.header });
    const hasDetail =
        typeof body === "object" && body !== null && ("detail" in body || "message" in body);
    return hasDetail
        ? new TempestApiError(envelope)
        : sdkApiError(envelope, RESUMABLE_ERROR_MESSAGES, key);
}

/**
 * Resolve a `Location` header against the creation endpoint, so a relative
 * upload URL works.
 *
 * tus servers are free to answer creation with either an absolute URL or a
 * path, and the spec does not prefer one — a client that only handles absolute
 * URLs breaks against half the implementations.
 *
 * The base is the URL the creation `POST` went to, as RFC 9110 §10.2.2 says
 * for `Location`, resolved the way the transport resolved it. Until 0.82.0 it
 * was the page's address: with an absolute `endpoint` on a tus host, a
 * `Location: /files/abc` pointed the chunks at the app's own origin (#530).
 *
 * @param value - The raw `Location` header.
 * @param endpoint - The creation endpoint the `POST` went to.
 * @returns An absolute URL, or the input when there is no base to resolve against.
 */
function resolveUploadUrl(value: string, endpoint: string): string {
    try {
        return new URL(value, resolveRequestUrl(endpoint) ?? undefined).href;
    } catch {
        return value;
    }
}

/**
 * Chunked, resumable upload speaking the **tus 1.0.0** protocol (core plus the
 * *creation* and *termination* extensions).
 *
 * ## Why tus and not a bespoke scheme
 *
 * A resumable client whose wire format is undocumented cannot be integrated, and
 * inventing one means the backend is ours forever. tus is a published spec with
 * off-the-shelf servers (`tusd`, `tuspy`, `tus-node-server`), so a caller can point
 * this at something they did not write.
 *
 * ## What the backend must implement
 *
 * Every request carries `Tus-Resumable: 1.0.0`.
 *
 * | Step | Request | Expected response |
 * | --- | --- | --- |
 * | Create | `POST {endpoint}` + `Upload-Length`, `Upload-Metadata`, `Idempotency-Key` | `201` + `Location` (the upload URL, absolute or endpoint-relative) |
 * | Probe | `HEAD {uploadUrl}` | `200`/`204` + `Upload-Offset` |
 * | Write | `PATCH {uploadUrl}` + `Upload-Offset`, `Content-Type: application/offset+octet-stream`, chunk body | `204` + the new `Upload-Offset`, past the one sent; `409` when the offset does not match |
 * | Discard | `DELETE {uploadUrl}` | `204` |
 *
 * ## The failure that actually happens
 *
 * A chunk that the server stored but whose response never arrived. The client
 * cannot tell that from a chunk that was lost, and re-sending it blindly would
 * duplicate bytes. Two things prevent that:
 *
 * - **Writes are addressed, not appended.** Every `PATCH` states the offset it
 *   writes at, so a retry after a lost response is asked to write bytes the server
 *   already has and answers `409`. On any retry the client re-reads the truth with
 *   `HEAD` first and continues from there.
 * - **Creation carries an `Idempotency-Key`** (from `generateIdempotencyKey`),
 *   persisted before the first attempt and reused on retry. tus has no idempotent
 *   creation of its own, so without this a lost `201` leaves an orphan upload on
 *   the server. A backend that honours the header returns the same `Location`; one
 *   that ignores it still works, it just keeps the orphan.
 *
 * @param options - Endpoint, file, and the knobs above.
 * @returns A handle with `start`/`pause`/`resume`/`abort` and live `state`/`offset`.
 *
 * @example
 * const upload = createResumableUpload({
 *     endpoint: "/api/uploads",
 *     file: recording,
 *     metadata: { filename: "nota.webm", ticket: ticketId },
 *     getToken: () => auth.getToken(),
 *     onProgress: ({ fraction }) => setPercent(Math.round(fraction * 100)),
 * });
 *
 * const done = await upload.start();
 * if (done) await api.post("/api/tickets/1/audio", { body: { url: done.url } });
 */
export function createResumableUpload(options: ResumableUploadOptions): ResumableUpload {
    const {
        endpoint,
        file,
        chunkSize = DEFAULT_CHUNK_SIZE,
        metadata,
        headers = {},
        getToken,
        getPrincipal: principalOption,
        trustedOrigins,
        withCredentials = false,
        csrf,
        key = uploadFingerprint(endpoint, file),
        storage = createLocalUploadStorage(),
        retry: retryOptions,
        onProgress,
        onStateChange,
    } = options;
    const getPrincipal = principalOption ?? sessionIdentityOf(getToken)?.current;
    if (getToken && !getPrincipal) warnTokenBound(getToken);

    let state: ResumableUploadState = "idle";
    let offset = 0;
    let url: string | null = null;
    let idempotencyKey: string | null = null;
    let owner: string | null | undefined;
    let attached = false;
    let abandoned = false;
    const generationOf = storage ? localGenerations.get(storage) : undefined;
    let generation = generationOf?.() ?? 0;

    /**
     * Who the resume record belongs to right now, as the fingerprint it is
     * stamped with.
     *
     * `getPrincipal` wins when given (`"p:…"`), and so does the session of a
     * `getToken` that `createTempestAuth` handed out, read as its principal.
     * Without either, a `getToken` getter
     * still names the credential every request carries, so the record is bound
     * to a fingerprint of the token (`"t:…"`) — never the token itself. Until
     * 0.82.0 a record written without `getPrincipal` had no owner at all and
     * was adopted by whoever picked an identical file next: `HEAD`/`PATCH` with
     * their token to the previous user's upload URL, and the previous user's
     * `Idempotency-Key` replayed on their creation (#528).
     *
     * A token rotates, a principal does not, which is why `getPrincipal` is
     * still the better binding: a reload after a refresh that happened while
     * no chunk was landing starts the upload over. `undefined` — no binding —
     * only when there is neither getter: an anonymous upload, or a cookie
     * session the SDK cannot see.
     *
     * @returns The fingerprint, `null` for nobody, `undefined` for unbound.
     */
    function currentOwner(): string | null | undefined {
        if (getPrincipal) return ownerFingerprint("p", getPrincipal());
        if (getToken) return ownerFingerprint("t", getToken());
        return undefined;
    }

    /**
     * Throw when the run can no longer go on as the account that attached it:
     * the principal changed, or the local storage was cleared under it.
     *
     * @throws {ResumableUploadSupersededError} In either case.
     */
    function assertCurrentOwner(): void {
        if (getPrincipal && ownerFingerprint("p", getPrincipal()) !== owner) {
            throw new ResumableUploadSupersededError("principal");
        }
        if (generationOf && generationOf() !== generation) {
            throw new ResumableUploadSupersededError("cleared");
        }
    }
    /**
     * Whether the account that attached this run is gone — the principal
     * changed or the local storage was cleared — checked only once the run has
     * attached, since an owner exists only from then on.
     *
     * Read by `abort({ discard: true })`. A handle kept from before an account
     * switch used to send the tus `DELETE` with the bearer of whoever is signed
     * in now and to delete the record under the file fingerprint without
     * checking whose it was; the default key is the same for the same file, so
     * it could be the next account's own resume record (security audit run-16).
     * When the owner moved, the discard only forgets this run's own record, as
     * a supersession does, and nothing goes to the server.
     *
     * A handle with no binding — a cookie session or an anonymous upload — is
     * checked too, against the `clear()` generation: up to 0.90.0 an unbound
     * owner short-circuited to `false`, and a handle kept from before
     * `clear()` sent the `DELETE` with the next session's cookies and deleted
     * that session's record under the same key (security audit run-17).
     *
     * Fails closed: a `getPrincipal` that throws counts as a moved owner, so
     * `abort()` neither rejects with it nor sends a request it cannot
     * attribute.
     *
     * @returns `true` when {@link assertCurrentOwner} would throw, for any
     * reason.
     */
    function ownerMoved(): boolean {
        if (!attached) return false;
        try {
            assertCurrentOwner();
            return false;
        } catch {
            return true;
        }
    }

    let stopping: "pause" | "abort" | null = null;
    let inFlight: InFlightRequest | null = null;
    let resumedFrom = 0;

    function setState(next: ResumableUploadState): void {
        if (state === next) return;
        state = next;
        onStateChange?.(next);
    }

    function report(loaded: number): void {
        onProgress?.({
            loaded,
            total: file.size,
            fraction: file.size === 0 ? 1 : loaded / file.size,
            resumedFrom,
        });
    }

    /**
     * Headers every tus request carries, with the credential scoped to the
     * endpoint's origin.
     *
     * The target is a parameter because after creation it is not ours: tus
     * answers `POST {endpoint}` with a `Location` the server chooses, and the
     * spec allows an absolute URL on another host — handing the upload to
     * object storage is the ordinary deployment, not an attack. Before 0.66.0
     * the bearer token followed that header wherever it pointed, along with the
     * file bytes.
     *
     * The CSRF token follows the same scope, and only on the methods that
     * write — which is why the method is a parameter too. So do the static
     * `headers` since 0.82.0: an `X-Api-Key` there is a credential, and until
     * then it went to a foreign `Location` along with the bytes (#530).
     *
     * @param target - The URL this particular request goes to.
     * @param method - The HTTP method of this request.
     * @returns The headers to send.
     */
    function baseHeaders(target: string, method: string): Record<string, string> {
        const inScope = isTrustedCredentialTarget(target, endpoint, trustedOrigins);
        const result: Record<string, string> = {
            ...(inScope ? headers : {}),
            "Tus-Resumable": TUS_VERSION,
        };
        const token = getToken?.();
        if (token && !("Authorization" in headers)) {
            if (inScope) {
                result.Authorization = `Bearer ${token}`;
            } else {
                reportSuppressedCredential(target, endpoint);
            }
        }
        Object.assign(
            result,
            csrfHeaders({
                method,
                url: target,
                reference: endpoint,
                csrf,
                trustedOrigins,
                headers,
            }),
        );
        return result;
    }

    function register(request: InFlightRequest): void {
        inFlight = request;
    }

    /**
     * Send one tus request of the run and check, once its answer arrived, that
     * the run still belongs to the account that sent it.
     *
     * The answer is that account's: a confirmed offset, a `Location`, or an
     * error envelope. Checked only before each request, as up to 0.87.0, an
     * answer that landed after the session moved still went on — a refused
     * chunk or creation rejected with the previous account's envelope into the
     * next account's `catch`, and a probe answered after the switch fell
     * through to a creation sent with the next account's bearer and the
     * previous account's `Idempotency-Key` (#642). The same contract
     * `createApiClient` applies with `getSessionEpoch`.
     *
     * @param init - The request.
     * @returns The answer, when the run is still the current account's.
     * @throws {ResumableUploadSupersededError} When the principal changed or
     *   the storage was cleared while the request was on the wire.
     */
    async function exchange(init: TusRequest): Promise<RawResponse> {
        const response = await sendRequest(init);
        assertCurrentOwner();
        return response;
    }

    /**
     * Delete the record this run wrote for the account it can no longer act
     * for, after a principal change stopped it.
     *
     * The record names that account's upload URL — which many tus servers
     * treat as the credential to the upload — and its `Idempotency-Key`, and
     * it now sits in the next account's storage. Nobody can use it: the owner
     * stamp keeps it from being adopted (#479), and a session bound through
     * `createTempestAuth` never comes back under the same key. Keeping it only
     * served the previous account switching back in the same tab, at the price
     * of leaving its capability where the next one can read it. The
     * comparison and the deletion go through `storage.deleteIf` when the
     * storage has it, so a record written between them is never the one
     * deleted; otherwise through `get` and `delete` (#657). The same
     * holds for an `abort()` without `discard` that lands after the switch,
     * with a chunk in flight or on a paused handle: up to 0.90.0 it returned
     * before this ran and left the record until a `clear()` (security audit
     * run-16 §6, #657). A record the
     * new account wrote under the same key in the meantime is not this run's,
     * and stays. A storage that fails here does not replace the supersession
     * the caller is about to receive.
     */
    async function forgetSupersededRecord(): Promise<void> {
        if (!idempotencyKey) return;
        const runKey = idempotencyKey;
        await forgetRecordIf(
            (record) => record.idempotencyKey === runKey && record.owner === owner,
        );
    }

    /**
     * Delete the record under `key` only when `ours` accepts the record
     * stored there now — through `storage.deleteIf` when the storage has it,
     * so a record written between the read and the delete is never the one
     * deleted; otherwise through `get` and `delete`.
     *
     * @param ours - Whether the record stored now is the one to forget.
     */
    async function forgetRecordIf(ours: (record: ResumableUploadRecord) => boolean): Promise<void> {
        if (!storage) return;
        if (storage.deleteIf) {
            await storage.deleteIf(key, ours);
            return;
        }
        const stored = await storage.get(key);
        if (stored && ours(stored)) await storage.delete(key);
    }

    /**
     * Forget the record of a discarded upload.
     *
     * A handle that ran deletes only the record carrying its own
     * `Idempotency-Key`. A handle bound to a bare token getter — no
     * `getPrincipal`, no `createTempestAuth` getter, no `clear()` at session
     * end — cannot see an account switch, so its discard after one takes this
     * branch; up to 0.91.0 it deleted whatever sat under the file fingerprint,
     * which can be the next account's resume record of the same file
     * (security audit run-17 §5, #684). A handle that never ran has no record
     * of its own, and discarding through it still forgets the file's record,
     * as documented.
     */
    async function forgetDiscardedRecord(): Promise<void> {
        if (!storage) return;
        if (!attached || idempotencyKey === null) {
            await storage.delete(key);
            return;
        }
        const runKey = idempotencyKey;
        await forgetRecordIf((record) => record.idempotencyKey === runKey);
    }

    /**
     * Whether a request to `target` carries the static `headers` — inside the
     * credential scope, with at least one — and must therefore refuse a
     * redirect, see {@link sendRequest}. Only those: the bearer token is
     * stripped by the browser on a cross-origin redirect, and the CSRF token
     * follows the reasoning `createApiClient` documents for it.
     *
     * @param target - The URL the request goes to.
     * @returns Whether the request goes out over `fetch` without redirects.
     */
    function holdsRedirects(target: string): boolean {
        return (
            Object.keys(headers).length > 0 &&
            isTrustedCredentialTarget(target, endpoint, trustedOrigins)
        );
    }

    /**
     * Write the resume record, stamped with whoever owns it now.
     *
     * Restamped on every write rather than fixed at attach, so a token refresh
     * mid-upload does not orphan the record: the next reload, with the new
     * token, still resumes it. With `getPrincipal` the stamp cannot drift —
     * {@link assertCurrentOwner} stops the run first.
     *
     * Written only over this run's own record — the one carrying its
     * `Idempotency-Key`, which the run stored itself before creating or
     * adopted when it attached. A handle bound to a bare token getter cannot
     * tell a refresh from another account's sign-in, and up to 0.101.0 it
     * wrote over whatever sat under the key: once B's run of the same file had
     * replaced the record, A's next chunk put A's upload URL back, stamped
     * with **B's** token, and B's next handle adopted A's upload; a record a
     * completed run or a discard had forgotten came back the same way
     * (security audit run-18, #782). A record that is not this run's — or no
     * record — means someone else decided what lives under the key, so the
     * run keeps uploading and stops writing. The read and the write are two
     * storage calls; a write landing between them is not caught.
     */
    async function persist(): Promise<void> {
        if (!storage || !url || !idempotencyKey) return;
        assertCurrentOwner();
        const runKey = idempotencyKey;
        const stored = await storage.get(key);
        if (stored?.idempotencyKey !== runKey) return;
        assertCurrentOwner();
        owner = currentOwner();
        await storage.set(key, {
            url,
            offset,
            size: file.size,
            idempotencyKey,
            updatedAt: Date.now(),
            ...(owner === undefined ? {} : { owner }),
        });
    }

    /**
     * Ask the server how much it holds. The only source of truth after any failure.
     */
    async function probe(target: string): Promise<number> {
        const response = await exchange({
            method: "HEAD",
            url: target,
            headers: baseHeaders(target, "HEAD"),
            withCredentials,
            register,
            holdRedirects: holdsRedirects(target),
        });
        if (response.status === 404 || response.status === 410) {
            throw sdkApiError(
                { status: response.status },
                RESUMABLE_ERROR_MESSAGES,
                "tempest.error.uploadExpired",
            );
        }
        const confirmed = parseOffset(response);
        if (confirmed === null) throw failed(response, "tempest.error.uploadOffsetMissing");
        return confirmed;
    }

    /**
     * Re-attach to a persisted upload, or create a new one.
     *
     * The persisted record is only trusted when the file size still matches, and the
     * offset it holds is re-checked with `HEAD` — the client's copy can be ahead of
     * the server's whenever the last response was lost.
     *
     * It is also only trusted when it carries the current owner's fingerprint
     * (see {@link currentOwner}); anyone else's is deleted, and the creation
     * that follows gets a fresh `Idempotency-Key`. With `getPrincipal`, the key
     * this handle kept in memory from an earlier run is reused only while the
     * principal is the same, which is what keeps creation idempotent across
     * `resume()` without storage.
     *
     * Bound by token, the handle's own record is the exception: a `resume()`
     * after a refresh finds the record it wrote itself, stamped with the token
     * of its last write, and continues it instead of starting over.
     *
     * The exception ends at `abort()` (#561). A token-bound handle cannot tell
     * a refresh from another account's sign-in — both are just a new token —
     * and `abort()` from `onSessionEnd` is what the docs give such a handle to
     * say the session ended. Until 0.82.0 a `resume()` after it still found
     * "its own" record and sent the next account's token to the previous
     * account's upload URL, with the previous account's `Idempotency-Key`.
     * Exempting only an unchanged owner fingerprint, as the audit suggested,
     * would not have worked: the fingerprint of a token-bound record changes on
     * every refresh, so the exception would have covered nothing. So a
     * `start()`/`resume()` after `abort()` attaches as a new handle would: the
     * URL and the `Idempotency-Key` kept in memory are dropped, and the stored
     * record is resumed only when its owner is the current one.
     *
     * A `clear()` of the default storage since the handle last attached ends
     * it the same way (#528). `clear()` in `onSessionEnd` is the only teardown
     * a session the SDK cannot see has — an HttpOnly cookie, with neither
     * `getToken` nor `getPrincipal` — and it already deleted the records and
     * stopped the runs in flight. A handle paused before it, though, kept the
     * previous session's `Idempotency-Key` in memory, and the next account's
     * `resume()` created its upload with it: a server whose idempotency store
     * is not scoped by caller answers that with the previous account's upload.
     *
     * On a principal change the previous principal's upload URL is dropped
     * together with its `Idempotency-Key`, at the same synchronous point where
     * `owner` moves. Until 0.101.0 only the key was dropped and the URL lived
     * until the creation below, after the awaited `storage.get`: an
     * `abort({ discard: true })` landing in that window found `ownerMoved()`
     * false — `owner` was already the new principal — and sent the tus `DELETE`
     * to the previous account's upload with the new account's bearer (security
     * audit run-20).
     */
    async function ensureUpload(): Promise<string> {
        if (abandoned || (attached && generationOf && generationOf() !== generation)) {
            abandoned = false;
            attached = false;
            url = null;
            idempotencyKey = null;
        }
        const current = currentOwner();
        if (attached && getPrincipal && current !== owner) {
            idempotencyKey = null;
            url = null;
            offset = 0;
        }
        const ownUrl = attached && !getPrincipal ? url : null;
        owner = current;
        attached = true;
        generation = generationOf?.() ?? 0;
        let stored = storage ? await storage.get(key) : null;
        const ownRecord = stored !== null && ownUrl !== null && stored.url === ownUrl;
        if (stored && owner !== undefined && stored.owner !== owner && !ownRecord) {
            await storage?.delete(key);
            stored = null;
        }
        if (stored && stored.size === file.size) {
            idempotencyKey = stored.idempotencyKey;
            if (stored.url) {
                try {
                    offset = await probe(stored.url);
                    url = stored.url;
                    return stored.url;
                } catch (error) {
                    if (error instanceof ResumableUploadSupersededError) throw error;
                    offset = 0;
                }
            }
        }

        setState("creating");
        idempotencyKey ??= generateIdempotencyKey();
        url = null;
        offset = 0;
        if (storage) {
            await storage.set(key, {
                url: "",
                offset: 0,
                size: file.size,
                idempotencyKey,
                updatedAt: Date.now(),
                ...(owner === undefined ? {} : { owner }),
            });
        }

        const creationHeaders: Record<string, string> = {
            ...baseHeaders(endpoint, "POST"),
            "Upload-Length": String(file.size),
            "Idempotency-Key": idempotencyKey,
        };
        const encoded = encodeMetadata(metadata);
        if (encoded) creationHeaders["Upload-Metadata"] = encoded;

        const response = await exchange({
            method: "POST",
            url: endpoint,
            headers: creationHeaders,
            withCredentials,
            register,
            holdRedirects: holdsRedirects(endpoint),
        });
        if (response.status !== 201) throw failed(response, "tempest.error.uploadCreationRefused");
        const locationHeader = response.header("Location");
        if (!locationHeader) throw failed(response, "tempest.error.uploadLocationMissing");

        url = resolveUploadUrl(locationHeader, endpoint);
        await persist();
        return url;
    }

    /** Push one chunk, resyncing the offset first when a previous attempt failed. */
    async function writeChunk(target: string, resync: { needed: boolean }): Promise<void> {
        assertCurrentOwner();
        if (resync.needed) {
            offset = await probe(target);
            resync.needed = false;
            report(offset);
            await persist();
            if (offset >= file.size) return;
        }

        const end = Math.min(offset + chunkSize, file.size);
        const from = offset;
        const response = await exchange({
            method: "PATCH",
            url: target,
            headers: {
                ...baseHeaders(target, "PATCH"),
                "Content-Type": "application/offset+octet-stream",
                "Upload-Offset": String(from),
            },
            body: file.slice(from, end),
            withCredentials,
            onProgress: (loaded) => report(Math.min(from + loaded, file.size)),
            register,
            holdRedirects: holdsRedirects(target),
        });

        if (response.status === 409 || response.status === 412) {
            resync.needed = true;
            throw failed(response, "tempest.error.uploadOffsetConflict");
        }
        if (response.status !== 204 && response.status !== 200) {
            throw failed(response, "tempest.error.uploadChunkRefused");
        }

        const confirmed = parseOffset(response);
        if (confirmed !== null && confirmed <= from) {
            throw sdkApiError(
                { status: response.status, code: UPLOAD_OFFSET_STALLED },
                RESUMABLE_ERROR_MESSAGES,
                "tempest.error.uploadOffsetStalled",
                { from, confirmed },
            );
        }
        offset = confirmed ?? end;
        report(offset);
        await persist();
    }

    /**
     * Drive the whole upload: attach or create, then chunk until complete.
     *
     * The `shouldRetry` predicate does double duty — besides deciding, it arms
     * `resync` so the next attempt re-reads the server's offset with `HEAD` before
     * writing. That is deliberate: it is the one place that sees *every* chunk
     * failure, whatever the cause, and after any failure the client's idea of the
     * offset is exactly what cannot be trusted.
     *
     * `resync` is armed only when the attempt is actually going to happen. A
     * caller's own `shouldRetry` still wins the decision, and still arms the
     * resync when it says yes — the flag describes what the *next* attempt must
     * do, so setting it for an attempt that never comes describes nothing.
     * {@link isRetriableChunkFailure} is the default, and it is where `409`/`412`
     * earn a retry the shared policy would refuse and `404`/`410` lose one it
     * would have granted.
     *
     * A completed run forgets only its own record (same `Idempotency-Key`,
     * through `storage.deleteIf` when the storage has it). Up to 0.101.0 it
     * deleted whatever sat under the key, which after an account switch a
     * token-bound handle cannot see is the next account's resume record of the
     * same file (security audit run-18, #782).
     *
     * @returns The result, or `null` when `pause`/`abort` stopped the run.
     */
    async function run(): Promise<ResumableUploadResult | null> {
        stopping = null;
        const target = await ensureUpload();
        resumedFrom = offset;
        setState("uploading");
        report(offset);

        const resync = { needed: false };
        while (offset < file.size) {
            if (stopping) break;
            await retry(() => writeChunk(target, resync), {
                retries: 5,
                ...retryOptions,
                shouldRetry: (error, attempt) => {
                    if (stopping) return false;
                    if (error instanceof ResumableUploadSupersededError) return false;
                    if (error instanceof DOMException && error.name === "AbortError") return false;
                    const again =
                        retryOptions?.shouldRetry?.(error, attempt) ??
                        isRetriableChunkFailure(error);
                    if (again) resync.needed = true;
                    return again;
                },
            });
        }

        if (stopping === "pause") {
            setState("paused");
            return null;
        }
        if (stopping === "abort") {
            setState("aborted");
            return null;
        }

        setState("done");
        const runKey = idempotencyKey;
        await forgetRecordIf((record) => record.idempotencyKey === runKey);
        return { url: target, size: file.size };
    }

    async function guarded(): Promise<ResumableUploadResult | null> {
        try {
            return await run();
        } catch (error) {
            if (
                stopping !== null ||
                (error instanceof DOMException && error.name === "AbortError")
            ) {
                setState(stopping === "abort" ? "aborted" : "paused");
                return null;
            }
            if (error instanceof ResumableUploadSupersededError && error.reason === "principal") {
                abandoned = true;
                await forgetSupersededRecord().catch(() => undefined);
            }
            setState("error");
            throw error;
        } finally {
            inFlight = null;
        }
    }

    function stop(reason: "pause" | "abort"): void {
        stopping = reason;
        inFlight?.abort();
        inFlight = null;
    }

    return {
        start: guarded,
        resume: guarded,
        pause: () => stop("pause"),
        abort: async ({ discard = false } = {}) => {
            stop("abort");
            abandoned = true;
            setState("aborted");
            if (!discard) {
                if (ownerMoved()) await forgetSupersededRecord().catch(() => undefined);
                return;
            }
            if (ownerMoved()) {
                await forgetSupersededRecord();
                return;
            }
            if (url) {
                await sendRequest({
                    method: "DELETE",
                    url,
                    headers: baseHeaders(url, "DELETE"),
                    withCredentials,
                    register: () => undefined,
                    holdRedirects: holdsRedirects(url),
                }).catch(() => undefined);
            }
            await forgetDiscardedRecord();
        },
        get state() {
            return state;
        },
        get offset() {
            return offset;
        },
        get url() {
            return url;
        },
        key,
    };
}
