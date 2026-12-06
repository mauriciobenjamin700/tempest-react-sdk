import {
    defaultShouldDehydrateQuery,
    dehydrate,
    hydrate,
    type Query,
    type QueryCacheNotifyEvent,
    type QueryClient,
} from "@tanstack/react-query";
import { sessionIdentityOf } from "../auth/session-identity";
import { createOfflineStore } from "../offline/create-offline-store";
import { isDevBuild } from "../utils/dev-mode";
import { ownerFingerprint } from "../utils/owner-fingerprint";

/**
 * Clears still running, per `databaseName` + `key` slot, across every handle.
 *
 * A handle's `clear()` deletes by key with no ordering against other handles,
 * so a new handle created on login while the previous one is still clearing
 * could `restore()` the previous user's snapshot before the delete lands, or
 * have its first write deleted by it. Every handle's `restore()` and writes
 * wait for the slot's pending clear first; the entry is dropped once settled.
 */
const pendingClears = new Map<string, Promise<unknown>>();

/**
 * The session a {@link persistQueryClientOffline} handle follows — what
 * `createTempestAuth` returns satisfies it, so pass the preset as is.
 *
 * Structural on purpose: the query module does not import the auth preset,
 * so an app that persists its cache without it pays nothing for it.
 */
export interface OfflineQuerySession {
    /** The key of the session signed in now, or `null` when nobody is. */
    sessionKey: () => string | null;
    /** Whether that session is settled, see `TempestAuth.isSessionKnown`. */
    isSessionKnown: () => boolean;
}

/** Options for {@link persistQueryClientOffline}. */
export interface OfflineQueryPersistenceOptions {
    /** The `QueryClient` to snapshot and restore. */
    queryClient: QueryClient;
    /** IndexedDB database name for the snapshot. Default `"TempestQueryCache"`. */
    databaseName?: string;
    /** Row key under which the snapshot is stored. Default `"tanstack-query"`. */
    key?: string;
    /**
     * Minimum gap between snapshot writes, in ms — cache churn is coalesced into
     * one trailing write per window. Default `1000`.
     */
    throttleMs?: number;
    /**
     * Who is signed in right now — a stable, non-secret id such as the user id;
     * `null`/`undefined` when nobody is. Read on every write, which stamps the
     * snapshot with a one-way fingerprint of it (never the id itself), on
     * `restore()`, which hydrates only a snapshot stamped with the same
     * fingerprint, and on cache changes until the handle is bound.
     *
     * `clear()` on logout already deletes the snapshot; this covers the session
     * that ends without it — a token that expired, a crash, a tab closed while
     * signed in. Without it, the next account to boot on the browser is shown
     * the previous account's cached responses (#531). A snapshot written before
     * this option was set carries no stamp and is not restored either; it is a
     * cache, so the cost is one cold start.
     *
     * A foreign snapshot is skipped, not deleted: a cookie app that only learns
     * the principal after a `/me` round trip would otherwise wipe its own cache
     * on every cold start. The next write replaces it.
     *
     * The handle is bound to the first signed-in owner it sees on a cache
     * change, a write or a restore — the cache change is what pins the owner of
     * data that a throttled write would otherwise stamp with whoever is signed
     * in a second later (#580). Once bound, a write under another owner —
     * nobody, because the token expired without `clear()`, or a second account
     * on the same tab — deletes the snapshot instead of stamping the bound
     * owner's cached responses with the new owner (#563); the same owner coming
     * back writes again. Writes
     * before anyone signs in stay anonymous and are restored while nobody is,
     * so an app that persists logged-out data keeps doing so. An anonymous
     * snapshot written by 0.82.0 is not restored (it may hold an expired
     * session's cache): one cold start, once.
     *
     * Read synchronously. A non-string, non-number value (the `Promise` of an
     * `async` getter) or a getter that throws reads as nobody. Omit it to restore
     * every snapshot, as before 0.82.0.
     *
     * `null` and `undefined` both mean **nobody is signed in** — the same
     * contract as every other `getPrincipal` in the SDK, so `() => user?.id`
     * keeps working. "Not known yet" (a cookie session before `/me` answers) is
     * a different state, and this getter cannot express it: pass
     * {@link OfflineQueryPersistenceOptions.isPrincipalKnown} for it. Without
     * that, a write that runs before `/me` stamps the signed-in user's
     * responses as anonymous, and a logged-out boot hydrates them (#590).
     *
     * A handle that hydrated an anonymous snapshot deletes it, instead of
     * writing, once someone signs in on it: the anonymous row may hold a
     * previous account's responses written before its principal was known, and
     * stamping them with the account now signed in is what handed them to it
     * (#590). To keep persisting, end it with `clear({ resetClient: true })`
     * and create a new handle: the in-memory client still holds what the
     * deleted row held, and a new handle on it would stamp that with the
     * account signed in. With {@link OfflineQueryPersistenceOptions.auth} a new
     * handle on such a client keeps deleting until the client is reset; with
     * `getPrincipal` alone, resetting it is up to the app.
     */
    getPrincipal?: () => string | number | null | undefined;
    /**
     * Whether `getPrincipal` already reflects the real session. Only read with
     * `getPrincipal`; omitted, the principal is always known, as before.
     *
     * For an app that learns who is signed in only after a round trip — a
     * cookie session resolved by `/me`, a token restored asynchronously —
     * return `false` until that answer arrives, whatever it is. While it is
     * `false`:
     *
     * - a write does not run and is re-armed for the next throttle window, so
     *   the responses already in the cache are stamped with the real owner, not
     *   as anonymous;
     * - a cache change does not bind the handle;
     * - `restore()` hydrates nothing — call it again once the principal is
     *   known.
     *
     * Without it, `null` before `/me` reads as "nobody": a session that ends
     * (tab closed) inside the first throttle window leaves the signed-in user's
     * responses stamped anonymous, for the next logged-out boot to hydrate
     * (#590).
     *
     * Read synchronously; a throw reads as not known, so it fails closed.
     *
     * With {@link OfflineQueryPersistenceOptions.auth} there is no need for
     * it; when both are given, both must say known.
     */
    isPrincipalKnown?: () => boolean;
    /**
     * The auth preset whose session owns the cache — pass what
     * `createTempestAuth` returned. The safe wiring for an app built on it:
     *
     * - the principal is `auth.sessionKey()` unless
     *   {@link OfflineQueryPersistenceOptions.getPrincipal} is given, so the
     *   cache belongs to one sign-in and survives reloads and token rotations
     *   of it; a new sign-in of the same account starts cold;
     * - the principal is known only while `auth.isSessionKnown()` says the
     *   session is settled — not while a `login()`, `restore()` or the boot
     *   `refresh()` is still deciding it — and, with a `getPrincipal` of your
     *   own, only once it names someone whenever a session is installed (a
     *   user id read from a profile that has not loaded yet is not "nobody");
     * - every session installed while the `QueryClient`'s cache lives is
     *   recorded — the preset notifies each install, and every cache change,
     *   write and restore reads `sessionKey()` too — not only the one a cache
     *   change happens to see. Once a second session, or nobody after one,
     *   was installed — a sign-out in another tab, a `logout()` without
     *   `clear()`, a second `login()` on top —, every write deletes the row
     *   and `restore()` hydrates nothing: the cache may hold the ended
     *   session's responses, including one the api client replayed with the
     *   bearer of a `login()` or boot `refresh()` that started after the
     *   request left with no token and ended before it landed (security audit
     *   run-12, C1). Nobody followed by a session is not an end, and a
     *   token rotation keeps the key;
     * - that record belongs to the `QueryClient`, not to the handle, so a new
     *   handle on the same client keeps deleting. Only a reset drops it:
     *   `clear({ resetClient: true })` once nobody is signed in — call it in
     *   `onSessionEnd` or after `logout()` —, after which nothing of the ended
     *   session stays in memory, or creating a handle on a client with empty
     *   caches. A reset while the session is still installed keeps the record
     *   ended, since a response of that session can still land after it
     *   (security audit run-14, C1). `clear()` without `resetClient` leaves the client as it is,
     *   so it marks the record ended instead: no handle on that client
     *   persists until it is reset (security audit run-13, C1);
     * - a handle only records sessions while it observes them: after
     *   `unsubscribe()` its `flush()` writes nothing, and a handle created on
     *   a client that already holds responses cannot know which session
     *   fetched them — create it before the first query, at boot;
     *   A session that is not this preset (an object of your own) is only
     *   read on cache changes, writes and restores, so a session installed
     *   and ended between two of them goes unseen;
     * - a `sessionKey()` that throws reads as not known, so nothing is written;
     * - a `setQueryData` made while nobody is signed in, after someone was on
     *   the client, is kept out of every snapshot until a fetch replaces its
     *   data — the late promise of an app that writes the ended session's data
     *   after the logout reset the client, when no handle watched it, used to
     *   be stamped with the next account (#653). The same holds with
     *   `getPrincipal` alone. Fetches, and writes before anyone signed in on
     *   the tab, persist as before.
     *
     * It does not call `clear()` on session end by itself: `clear()` ends the
     * handle, and the row is already deleted on the next write. Keep calling
     * `clear()` on logout, which also stops persisting at once.
     *
     * Before it, a cookie app had to wire `isPrincipalKnown` by hand, and the
     * doc saying so was the only guard: without it, a tab closed before `/me`
     * answered left the signed-in account's responses stamped anonymous for
     * the next signed-out boot to hydrate (#596). Call `restore()` after the
     * boot `auth.refresh()` settles; called before, it hydrates only what
     * nobody owns.
     */
    auth?: OfflineQuerySession;
}

/** Options for {@link OfflineQueryPersistence.clear}. */
export interface OfflineQueryClearOptions {
    /**
     * Also clear the in-memory `QueryClient` (`queryClient.clear()`) once
     * persistence has stopped and the snapshot is deleted — the one-call logout.
     * Default `false`: the client belongs to the app, which may want to keep
     * public queries (a catalog, feature flags) across sessions and drop only
     * the user-scoped keys with `removeQueries`.
     *
     * With `auth`, only the reset lets a new handle on the same client persist
     * the next session, and only a reset made once nobody is signed in: one
     * made while the session is still installed keeps the record ended, until
     * a handle is created on an empty client (security audit run-14, C1). Without it the client still holds the ended session's
     * responses, so `clear()` marks the client's session record ended and
     * every handle on it deletes its row instead of writing, until the client
     * is reset or a handle is created on it with empty caches. Before 0.85.0,
     * `clear()` dropped that record, and the handle created at login stamped
     * the previous account's responses with the new one (security audit
     * run-13, C1).
     */
    resetClient?: boolean;
}

/** Handle returned by {@link persistQueryClientOffline}. */
export interface OfflineQueryPersistence {
    /**
     * Load the persisted snapshot into the `QueryClient`. Call once on boot,
     * before rendering queries, so cached data is available offline. A no-op
     * once {@link OfflineQueryPersistence.clear} has been called, and — with
     * `getPrincipal` — for a snapshot written under another principal or while
     * `isPrincipalKnown` returns `false`; call it again once it is known.
     */
    restore: () => Promise<void>;
    /**
     * Write the current cache snapshot immediately (bypassing the throttle). A
     * no-op once {@link OfflineQueryPersistence.clear} has been called, and,
     * with `auth`, once {@link OfflineQueryPersistence.unsubscribe} has.
     */
    flush: () => Promise<void>;
    /**
     * Stop persisting and drop the pending write. Idempotent.
     *
     * With `auth`, a later `flush()` writes nothing: the handle no longer sees
     * sessions installed and ended, so it cannot tell whose responses the
     * cache holds (security audit run-13, N3).
     */
    unsubscribe: () => void;
    /**
     * End the persisted session (e.g. on logout) and delete the snapshot.
     *
     * Terminal for this handle: it cancels the pending throttled write, stops
     * persisting cache changes, waits for any write already in flight and only
     * then deletes the row — so neither a write pending in the last throttle
     * window nor cache activity after logout (the next user's first query) can
     * re-persist the previous user's responses. Afterwards `restore`/`flush`
     * are no-ops; to persist a new session, call
     * {@link persistQueryClientOffline} again after login. In a dev build
     * (`isDevBuild()`), the first `restore`, `flush` or added/updated query on
     * an ended handle logs one `console.warn` saying so, because a handle kept
     * at module scope would otherwise stop persisting in silence.
     *
     * Ordered against other handles on the same `databaseName` + `key`: until
     * this clear settles, a new handle's `restore()` and writes wait for it, so
     * a handle created on login without awaiting the logout neither hydrates
     * the previous snapshot nor has its first write deleted.
     *
     * If the delete rejects, `resetClient` still clears the client and the
     * rejection reaches the caller.
     *
     * The in-memory `QueryClient` is cleared only with `resetClient: true`, and
     * then only after persistence has stopped, so the reset itself cannot
     * trigger a write. It is opt-in because the app owns the client and the
     * shape of its logout: it may keep public queries and drop only the
     * user-scoped keys with `removeQueries`. Because persistence is already
     * off, that manual call can come before or after this one.
     *
     * With `auth`, the reset decides whether the next session persists on the
     * same client. With it, the client's session record is dropped after
     * `queryClient.clear()` when nobody is signed in by then, and a handle
     * created at login persists the new account. Reset in `onSessionEnd` or
     * after `logout()`: a reset while the session is still installed keeps the
     * record ended, because a query of that session landing before the logout
     * would otherwise be stamped with the next account (security audit run-14,
     * C1). Without it, the client still holds this session's responses,
     * so the record is marked ended — never dropped — and every handle on the
     * client, a new one or one on another `key`, deletes its row instead of
     * writing until the client is reset or a handle is created on it with
     * empty caches (security audit run-13, C1).
     *
     * Idempotent and safe to call concurrently; every call deletes the row
     * again.
     *
     * @param options - `resetClient` also clears the in-memory `QueryClient`.
     */
    clear: (options?: OfflineQueryClearOptions) => Promise<void>;
}

/**
 * Whether the app says its principal is settled.
 *
 * @param isPrincipalKnown - The app's getter, if any.
 * @returns `true` without a getter; `false` when it returns anything but
 * `true` or throws, so an unknown principal fails closed.
 */
function principalKnown(isPrincipalKnown: (() => boolean) | undefined): boolean {
    if (!isPrincipalKnown) return true;
    try {
        return isPrincipalKnown() === true;
    } catch {
        return false;
    }
}

/**
 * The sessions whose responses a `QueryClient`'s in-memory cache may hold, as
 * the `auth` handles on it saw them.
 *
 * Kept per client, not per handle, because the cache is the client's: a handle
 * created after another one stopped persisting (the advice of the dev warning)
 * still sits on the cache that holds the ended session's responses, and used to
 * stamp them with the session signed in when it was created (security audit
 * run-12, hardening). The entry is dropped only once the client is reset: by
 * `clear({ resetClient: true })`, after `queryClient.clear()` and only when
 * nobody is signed in by then (security audit run-14, C1), and when a
 * handle is created on a client whose caches are empty. `clear()` without the
 * reset marks it ended instead, because the client still holds the session's
 * responses, and it may be shared by a handle on another `key` (security audit
 * run-13, C1).
 */
interface ClientSessions {
    /** The first session seen installed, or `null` while none has been. */
    session: string | null;
    /** Whether a handle hydrated an anonymous snapshot into this client. */
    hydratedAnonymous: boolean;
    /**
     * Whether the cache may hold a session that is not the one installed now:
     * a second session, or nobody after one. Never reset while the entry lives.
     */
    ended: boolean;
}

const clientSessions = new WeakMap<QueryClient, ClientSessions>();

/**
 * Record the session installed now on a client's lineage.
 *
 * Every session installed while the cache lives counts, not only the one a
 * cache change happens to see: the api client replays a request that left
 * without a token with the bearer of a `login()` or boot `refresh()` still in
 * flight, so a response can belong to a session that was installed and ended
 * between two cache events, with nobody signed in at both (security audit
 * run-12, C1). The lineage ends when a second session or nobody follows the
 * first one, and when someone signs in on a client holding a hydrated
 * anonymous snapshot, which may be a previous account's (#590). Nobody
 * followed by a session is not an end: responses fetched while nobody was
 * signed in carry no account.
 *
 * @param lineage - The client's entry.
 * @param current - The key of the session installed now, or `null`.
 */
function recordSession(lineage: ClientSessions, current: string | null): void {
    if (lineage.ended) return;
    if (current === null) {
        lineage.ended = lineage.session !== null;
        return;
    }
    if (lineage.hydratedAnonymous || (lineage.session !== null && lineage.session !== current)) {
        lineage.ended = true;
        return;
    }
    lineage.session = current;
}

/**
 * Whether nobody is signed in on `auth`.
 *
 * @param auth - The session the handle follows.
 * @returns `true` only when `sessionKey()` returns `null`; a throw reads as
 * signed in, so the caller fails closed.
 */
function sessionIsOver(auth: OfflineQuerySession): boolean {
    try {
        return auth.sessionKey() === null;
    } catch {
        return false;
    }
}

/**
 * Whether the client holds no query and no mutation — nothing any session
 * could have left in it.
 *
 * @param queryClient - The client.
 * @returns `true` when both caches are empty.
 */
function clientIsEmpty(queryClient: QueryClient): boolean {
    return (
        queryClient.getQueryCache().getAll().length === 0 &&
        queryClient.getMutationCache().getAll().length === 0
    );
}

/**
 * A session source a live handle registered on a client's watcher: how it
 * reads whether someone is signed in, and the listener it holds on the
 * preset, if any.
 */
interface WatchedSource {
    /** Whether someone is signed in on this source now; may throw. */
    signedIn: () => boolean;
    /** Removes this source's listener from the preset, while it holds one. */
    stop: (() => void) | null;
}

/**
 * The queries of a client whose data no session can answer for, as the
 * client-wide watcher of {@link watchSignedOutWrites} saw them written.
 *
 * Kept per client and never torn down with a handle, because the write it
 * exists for lands when no handle watches: after the ended session's handle
 * called `clear({ resetClient: true })`, which drops the client's lineage, and
 * before the next account's handle exists (#653).
 */
interface SignedOutWrites {
    /** Whether someone was seen signed in while the client lived. */
    sessionSeen: boolean;
    /** Queries written with `setQueryData` while nobody was, after that. */
    unattributed: WeakSet<Query>;
    /** The sources of the handles live on the client now. */
    live: Set<WatchedSource>;
    /** The source read once no handle is live: the last one disposed. */
    last: WatchedSource | null;
}

const signedOutWrites = new WeakMap<QueryClient, SignedOutWrites>();

/**
 * Read a source, failing closed.
 *
 * @param source - The source.
 * @returns Whether it says someone is signed in; a throw reads as nobody.
 */
function sourceSignedIn(source: WatchedSource): boolean {
    try {
        return source.signedIn();
    } catch {
        return false;
    }
}

/**
 * Note on the record whether someone is signed in now, by the sources it
 * follows: every live handle's, or the last disposed one's once none is live.
 *
 * Fails closed both ways. A session seen on any source marks the record, so a
 * later signed-out write is kept out; a write counts as signed in only when
 * every live source says so, so a handle whose own session ended is not
 * vouched for by another one still signed in. Once a session was seen,
 * nothing a preset notification could note changes, so every listener the
 * record holds on a preset is removed.
 *
 * @param record - The client's record.
 * @returns Whether a write made now is attributed to a session.
 */
function noteSessions(record: SignedOutWrites): boolean {
    const sources = record.live.size > 0 ? [...record.live] : record.last ? [record.last] : [];
    const readings = sources.map(sourceSignedIn);
    if (!record.sessionSeen && readings.some(Boolean)) {
        record.sessionSeen = true;
        for (const source of record.live) {
            source.stop?.();
            source.stop = null;
        }
    }
    return readings.length > 0 && readings.every(Boolean);
}

/** What {@link watchSignedOutWrites} hands a handle. */
interface SignedOutWatch {
    /** The client's record, shared by every handle on it. */
    record: SignedOutWrites;
    /** Unregister the handle's source, once it is disposed. Idempotent. */
    release: () => void;
}

/**
 * Watch, for the whole life of `queryClient`, the writes no session answers
 * for: a `setQueryData` (a `success` with `manual: true` in TanStack's
 * `updated` event) made while nobody is signed in, once someone was. The
 * first handle with `auth` or `getPrincipal` on the client installs the cache
 * listener; every handle registers its own session source while it lives.
 *
 * Such a write is usually the promise of an app that started in the session
 * that just ended — an `onSuccess` that awaits something of its own, then
 * writes the account's data — and lands after the logout reset the client.
 * Nothing tells it apart from a visitor's write, so the query is kept out of
 * every snapshot until a fetch replaces its data; the rest of the cache, and
 * the persistence of the next account, are untouched. Before #653 the next
 * account's handle started a new lineage on that client and stamped the ended
 * session's data with its own fingerprint (security audit run-14 U7, run-15).
 *
 * The sources read are the live handles', not the first handle's: before
 * #684 the record kept reading the session of the first handle created on the
 * client and never removed the listener it added to that preset, so a later
 * handle on another session was not watched by its own, and every client that
 * had a handle left one listener on the preset for good (security audit
 * run-17). A preset listener is now held only while its handle lives and no
 * session was seen yet; once no handle is live, the last one disposed is read
 * on cache events, which keeps the #653 gap — after the ended session's handle
 * cleared, before the next one exists — watched.
 *
 * A fetch is not filtered: its response came through the app's request layer,
 * and `auth.api` already refuses one of an ended session (#609). A write while
 * nobody ever signed in on the tab is a visitor's and is persisted as before.
 * A signed-in read that throws counts as nobody, so the write is kept out.
 *
 * @param queryClient - The client.
 * @param signedIn - Whether someone is signed in now on the handle's session;
 * may throw.
 * @param subscribe - Notifies every session install or end, when the session
 * is the preset's, so one installed and ended between two cache events counts.
 * @returns The client's record and the handle's release.
 */
function watchSignedOutWrites(
    queryClient: QueryClient,
    signedIn: () => boolean,
    subscribe: ((listener: () => void) => () => void) | undefined,
): SignedOutWatch {
    let record = signedOutWrites.get(queryClient);
    if (!record) {
        const created: SignedOutWrites = {
            sessionSeen: false,
            unattributed: new WeakSet(),
            live: new Set(),
            last: null,
        };
        record = created;
        signedOutWrites.set(queryClient, created);
        queryClient.getQueryCache().subscribe((event: QueryCacheNotifyEvent) => {
            const now = noteSessions(created);
            if (event.type !== "updated" || event.action.type !== "success") return;
            if (event.action.manual !== true) {
                created.unattributed.delete(event.query);
            } else if (created.sessionSeen && !now) {
                created.unattributed.add(event.query);
            }
        });
    }
    const watched = record;
    const source: WatchedSource = { signedIn, stop: null };
    watched.live.add(source);
    if (!watched.sessionSeen && subscribe) {
        source.stop = subscribe(() => {
            noteSessions(watched);
        });
    }
    noteSessions(watched);
    return {
        record: watched,
        release: () => {
            if (!watched.live.delete(source)) return;
            source.stop?.();
            source.stop = null;
            watched.last = source;
        },
    };
}

/**
 * Owner stamp of a snapshot written while nobody was signed in.
 *
 * Not a fingerprint (`ownerFingerprint` only yields `p:` + 16 hex characters),
 * so it never matches a signed-in owner. It replaces the `null` stamp of 0.82.0
 * on purpose: a `null` row from 0.82.0 may hold the cache of a session that
 * expired before the write (#563), and nothing in it tells that row apart from
 * genuinely anonymous data, so `restore()` skips it — one cold start, once.
 */
const ANONYMOUS_SNAPSHOT_OWNER = "p:anonymous";

interface Snapshot {
    id: string;
    state: ReturnType<typeof dehydrate>;
    /**
     * Owner fingerprint, or {@link ANONYMOUS_SNAPSHOT_OWNER}, when `getPrincipal`
     * was set at write time; absent otherwise.
     */
    owner?: string | null;
}

/**
 * Fingerprint whoever `getPrincipal` says is signed in.
 *
 * @param getPrincipal - The app's principal getter.
 * @returns The fingerprint, or `null` for nobody, a non-identity value or a throw.
 */
function currentOwner(getPrincipal: () => unknown): string | null {
    try {
        return ownerFingerprint("p", getPrincipal());
    } catch {
        return null;
    }
}

/**
 * Persist a TanStack `QueryClient` cache to IndexedDB (via
 * {@link createOfflineStore}) and restore it on boot — so a reload or a cold
 * offline start shows the last-known data instead of empty screens.
 *
 * Self-contained: uses `dehydrate`/`hydrate` from `@tanstack/react-query`
 * directly, so no `@tanstack/react-query-persist-client` dependency is needed.
 * Writes are throttled and subscribe to the query cache; call `unsubscribe` on
 * teardown. Dexie is a peer dependency of the offline store — install it.
 *
 * @param options - The client plus storage/throttle configuration.
 * @returns A handle with `restore`, `flush`, `clear` and `unsubscribe`.
 *
 * `clear()` is terminal for the handle (see {@link OfflineQueryPersistence.clear}):
 * a logout that only deleted the row used to be undone by the pending write or
 * by the next cache event, restoring the previous user's data on the next boot
 * (#440).
 *
 * @example
 * const persistence = persistQueryClientOffline({ queryClient });
 * await persistence.restore();
 *
 * async function logout(): Promise<void> {
 *     await persistence.clear({ resetClient: true });
 * }
 */
export function persistQueryClientOffline(
    options: OfflineQueryPersistenceOptions,
): OfflineQueryPersistence {
    const { queryClient, throttleMs = 1000, auth } = options;
    const appPrincipal = options.getPrincipal;
    const getPrincipal = appPrincipal ?? auth?.sessionKey;
    const isPrincipalKnown = auth
        ? (): boolean => {
              const session = auth.sessionKey();
              return (
                  principalKnown(options.isPrincipalKnown) &&
                  auth.isSessionKnown() &&
                  (appPrincipal === undefined ||
                      session === null ||
                      currentOwner(appPrincipal) !== null)
              );
          }
        : options.isPrincipalKnown;
    const key = options.key ?? "tanstack-query";
    const databaseName = options.databaseName ?? "TempestQueryCache";
    const store = createOfflineStore<Snapshot, string>({
        databaseName,
        version: 1,
        tableName: "cache",
        indexes: "&id",
        keyPath: "id",
    });

    const slot = `${databaseName}\u0000${key}`;
    let ended = false;
    let detached = false;
    let warnedEnded = false;
    let warnedRebound = false;
    let boundOwner: string | null = null;
    let hydratedAnonymous = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const inFlight = new Set<Promise<unknown>>();

    async function afterPendingClear(): Promise<void> {
        const pending = pendingClears.get(slot);
        if (pending) await pending;
    }

    function warnEnded(): void {
        if (warnedEnded || !isDevBuild()) return;
        warnedEnded = true;
        console.warn(
            "[tempest-react-sdk] persistQueryClientOffline: handle ended by clear(); " +
                "create a new one after login to keep persisting.",
        );
    }

    function warnRebound(): void {
        if (warnedRebound || !isDevBuild()) return;
        warnedRebound = true;
        console.warn(
            "[tempest-react-sdk] persistQueryClientOffline: an account signed in on a " +
                "handle holding another session's cache; its snapshot is deleted instead of " +
                "written. Call clear({ resetClient: true }), then create a new handle.",
        );
    }

    if (auth && clientIsEmpty(queryClient)) clientSessions.delete(queryClient);

    const watcher = auth
        ? watchSignedOutWrites(
              queryClient,
              () => auth.sessionKey() !== null,
              sessionIdentityOf(auth.sessionKey)?.subscribe,
          )
        : getPrincipal
          ? watchSignedOutWrites(queryClient, () => currentOwner(getPrincipal) !== null, undefined)
          : null;
    const outOfSession = watcher?.record ?? null;

    /**
     * Dehydrate the client, leaving out the queries written while nobody was
     * signed in after a session ended (see `watchSignedOutWrites`), on top of
     * the client's own `dehydrate.shouldDehydrateQuery` or TanStack's default.
     *
     * @returns The state to persist.
     */
    function snapshotState(): ReturnType<typeof dehydrate> {
        if (!outOfSession) return dehydrate(queryClient);
        const shouldDehydrate =
            queryClient.getDefaultOptions().dehydrate?.shouldDehydrateQuery ??
            defaultShouldDehydrateQuery;
        return dehydrate(queryClient, {
            shouldDehydrateQuery: (query) =>
                !outOfSession.unattributed.has(query) && shouldDehydrate(query),
        });
    }

    function lineage(): ClientSessions {
        let entry = clientSessions.get(queryClient);
        if (!entry) {
            entry = { session: null, hydratedAnonymous: false, ended: false };
            clientSessions.set(queryClient, entry);
        }
        return entry;
    }

    /**
     * Record on the client's lineage the session `auth` holds now. Runs on
     * every auth state change the preset notifies, and on every cache change,
     * write and restore. A `sessionKey()` that throws records nothing.
     *
     * @returns Whether the client's cache may hold a session that has ended.
     */
    function observeSession(): boolean {
        if (!auth || ended) return false;
        const entry = lineage();
        try {
            recordSession(entry, auth.sessionKey());
        } catch {
            return entry.ended;
        }
        return entry.ended;
    }

    const unsubscribeSession = auth
        ? (sessionIdentityOf(auth.sessionKey)?.subscribe(observeSession) ?? null)
        : null;
    observeSession();

    /**
     * Write the snapshot, or delete the row when the session it holds is over.
     *
     * With `getPrincipal`, the handle is bound to the first signed-in owner it
     * sees on a cache change, a write or a restore. A write under any other owner — nobody, after a token
     * expired, or a second account signing in on the same tab — deletes the row
     * instead of stamping it: the in-memory cache still holds the bound owner's
     * responses, and stamping them with the new owner is what handed them to the
     * next account (#563). The same owner coming back writes again.
     *
     * A second account (not an expiry) means the app kept the handle across a
     * login, which stops persistence for that account in silence; a dev build
     * logs one `console.warn` saying so, as for a handle ended by `clear()`.
     * Someone signing in on a handle that hydrated an anonymous snapshot is
     * treated the same way: that row may hold an account's responses written
     * before its principal was known, so it is deleted, not re-stamped (#590).
     *
     * While `isPrincipalKnown` says the principal is not settled, nothing is
     * written and the write is re-armed for the next window (#590).
     *
     * With `auth`, a client whose lineage ended — a second session, or nobody
     * after one, was installed while its cache lived — deletes the row as
     * well, whatever the handle is bound to (security audit run-12, C1).
     */
    async function save(): Promise<void> {
        if (ended || (auth && detached)) return;
        await afterPendingClear();
        if (ended || (auth && detached)) return;
        if (getPrincipal && !principalKnown(isPrincipalKnown)) {
            schedule();
            return;
        }
        const snapshot: Snapshot = { id: key, state: snapshotState() };
        let foreign = false;
        if (getPrincipal) {
            const owner = currentOwner(getPrincipal);
            foreign =
                observeSession() ||
                (boundOwner !== null && owner !== boundOwner) ||
                (hydratedAnonymous && owner !== null);
            if (foreign && owner !== null) warnRebound();
            boundOwner ??= owner;
            snapshot.owner = owner ?? ANONYMOUS_SNAPSHOT_OWNER;
        }
        const write = foreign ? store.delete(key) : store.put(snapshot);
        inFlight.add(write);
        try {
            await write;
        } finally {
            inFlight.delete(write);
        }
    }

    function cancelTimer(): void {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
    }

    function schedule(): void {
        if (timer || ended) return;
        timer = setTimeout(() => {
            timer = null;
            void save();
        }, throttleMs);
    }

    /**
     * Schedule a write for cache activity, or detach once the handle has ended.
     *
     * With `getPrincipal`, an unbound handle is bound here, to whoever is
     * signed in when the cache changes — not only by a write or a restore. The
     * write is throttled, so the principal it reads can already be someone
     * else's: a session that expired inside the first window used to stamp the
     * previous user's responses `p:anonymous`, which the next logged-out boot
     * hydrated and the next account re-stamped as its own; an account that
     * signed in inside it got them stamped as its own directly (#580). Binding
     * at event time pins the owner of the data, so that write deletes instead.
     * An event while nobody is signed in leaves the handle unbound, which keeps
     * the cookie app whose principal arrives after `/me` persisting; so does
     * an event while `isPrincipalKnown` says the principal is not settled.
     * With `auth`, every event also records the session installed now on the
     * client's lineage, see `recordSession`.
     */
    function onCacheEvent(event: QueryCacheNotifyEvent): void {
        if (!ended) {
            observeSession();
            if (getPrincipal && principalKnown(isPrincipalKnown)) {
                boundOwner ??= currentOwner(getPrincipal);
            }
            schedule();
            return;
        }
        if (event.type !== "added" && event.type !== "updated") return;
        unsubscribeCache();
        warnEnded();
    }

    const unsubscribeCache = queryClient.getQueryCache().subscribe(onCacheEvent);

    /**
     * Wait for the writes in flight, delete the row and, with `resetClient`,
     * reset the client.
     *
     * Only that reset drops the client's lineage, after `queryClient.clear()`,
     * and only once nobody is signed in: the session is then over, nothing of
     * it is left in memory to stamp, and the next session starts a new lineage.
     * A reset while a session is still installed keeps the lineage ended, as
     * `clear()` marked it: this handle no longer observes the session, so a
     * response of it fetched after the reset (a refetch, an interval, a focus)
     * would otherwise reach the next account's handle as anonymous data and be
     * stamped with that account (security audit run-14, C1, #609). A new handle
     * created on an empty client still starts afresh. A `sessionKey()` that
     * throws reads as signed in, so the lineage is kept.
     *
     * @param resetClient - Whether to clear the in-memory `QueryClient`.
     */
    async function endSession(resetClient: boolean): Promise<void> {
        try {
            await Promise.allSettled([...inFlight]);
            await store.delete(key);
        } finally {
            if (resetClient) {
                queryClient.clear();
                if (auth && sessionIsOver(auth)) clientSessions.delete(queryClient);
            }
        }
    }

    return {
        async restore() {
            if (ended) {
                warnEnded();
                return;
            }
            await afterPendingClear();
            if (ended) return;
            const snapshot = await store.get(key);
            if (!snapshot || ended) return;
            if (getPrincipal) {
                if (!principalKnown(isPrincipalKnown) || observeSession()) return;
                const owner = currentOwner(getPrincipal);
                if (snapshot.owner !== (owner ?? ANONYMOUS_SNAPSHOT_OWNER)) return;
                boundOwner ??= owner;
                if (owner === null) {
                    hydratedAnonymous = true;
                    if (auth) lineage().hydratedAnonymous = true;
                }
            }
            hydrate(queryClient, snapshot.state);
        },
        async flush() {
            if (ended) {
                warnEnded();
                return;
            }
            cancelTimer();
            await save();
        },
        unsubscribe() {
            detached = true;
            cancelTimer();
            unsubscribeCache();
            unsubscribeSession?.();
            watcher?.release();
        },
        async clear(clearOptions = {}) {
            ended = true;
            cancelTimer();
            unsubscribeSession?.();
            watcher?.release();
            if (auth) lineage().ended = true;
            const previous = pendingClears.get(slot);
            const run = endSession(clearOptions.resetClient ?? false);
            const settled = Promise.allSettled([previous, run]);
            pendingClears.set(slot, settled);
            void settled.then(() => {
                if (pendingClears.get(slot) === settled) pendingClears.delete(slot);
            });
            await run;
        },
    };
}
