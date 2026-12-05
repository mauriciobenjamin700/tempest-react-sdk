/**
 * @tempest-limits file-lines, function-lines — outbox drain, pull-with-watermark,
 * conflict resolution and the single-flight guard are one loop by necessity: a pull
 * that lands mid-drain must not advance the watermark past records the outbox has
 * not pushed yet. Splitting the phases hands that ordering to whoever calls them in
 * the right sequence.
 */
import { randomId } from "../utils/ids";
import { ownerFingerprint } from "../utils/owner-fingerprint";
import { createOfflineStore } from "./create-offline-store";
import {
    pendingAttachmentBytes,
    readStoragePersisted,
    uploadEntryAttachments,
    type OutboxAttachmentRef,
    type OutboxAttachments,
} from "./outbox-attachments";

/**
 * Mutation kinds queued in the outbox.
 *
 * `create`/`update` carry a snapshot of the record; `delete` needs only the
 * record id. The distinction between `create` and `update` is advisory — the
 * engine treats both as "deliver this record" and leaves the create-vs-update
 * decision to the app's `deliver` callback (a `PUT` upsert usually ignores it).
 */
export type OutboxOp = "create" | "update" | "delete";

/**
 * A single queued mutation.
 *
 * @typeParam TPayload - The record snapshot shape carried by
 *   `create`/`update` entries (omitted for `delete`).
 */
export interface OutboxEntry<TPayload = unknown> {
    /** Stable per-entry id (generated with {@link randomId}). */
    id: string;
    /** The mutation kind. */
    op: OutboxOp;
    /** Primary key of the record the mutation targets. */
    recordId: string;
    /**
     * Epoch milliseconds when the mutation was queued, and the FIFO sort key for
     * `listPending()` and the delivery loop. Strictly increasing per engine
     * instance: entries queued inside the same millisecond are spaced by 1ms so
     * the order never depends on how the index breaks a tie.
     */
    enqueuedAt: number;
    /** How many delivery attempts have been made so far. */
    attempts: number;
    /** Last delivery error message, kept for UI/debug. */
    lastError?: string;
    /** Record snapshot for `create`/`update`. Omitted for `delete`. */
    payload?: TPayload;
    /**
     * One-way fingerprint of whoever was signed in when the entry was queued
     * (`null` for nobody), stamped only when the engine has
     * {@link OfflineSyncConfig.getPrincipal}. Absent on entries queued without
     * it, which are delivered as before.
     */
    owner?: string | null;
    /**
     * The uploaded files of the entry, in the order
     * {@link OutboxAttachments.list} returned them. Set only on the entry handed
     * to `deliver` when {@link OfflineSyncConfig.attachments} is configured, and
     * never stored in the outbox.
     */
    attachments?: OutboxAttachmentRef[];
}

/**
 * Why a sync run was triggered. The listed values are the common ones; any
 * string is accepted so apps can add their own telemetry labels.
 */
export type SyncTrigger =
    "boot" | "online-event" | "after-mutation" | "manual" | "interval" | (string & {});

/**
 * One page of the server delta pull.
 *
 * @typeParam TRemote - The server-side item shape.
 */
export interface PullPage<TRemote> {
    /** Items changed since the watermark, in this page. */
    items: TRemote[];
    /** Cursor for the next page, or `null` when this is the last page. */
    nextCursor: string | null;
    /**
     * Server clock to persist as the next watermark once the whole delta is
     * applied. `null` leaves the watermark unchanged.
     */
    serverTime: string | null;
}

/** Outcome of a single {@link OfflineSync.flush} run. */
export interface SyncRunSummary {
    /** The trigger passed to `flush`. */
    trigger: SyncTrigger;
    /** Entries delivered to the server this run. */
    succeeded: number;
    /** Entries that failed and stay queued for the next run. */
    failed: number;
    /**
     * Entries left untried because an earlier entry for the **same record**
     * failed this run, or was held (see {@link SyncRunSummary.held}).
     *
     * They stay queued and are attempted next run, in order. Counted apart from
     * `failed` because they were never sent: reporting them as failures would
     * blame the server for a decision this engine made, and folding them in would
     * make `succeeded + failed` stop accounting for the queue.
     */
    deferred: number;
    /** Total wall-clock milliseconds the run took. */
    durationMs: number;
    /** `true` when the run was skipped because the device was offline. */
    skipped: boolean;
    /** Last delivery error message seen this run, or `null` when none failed. */
    lastError: string | null;
    /**
     * `true` when {@link OfflineSync.clearOutbox} or {@link OfflineSync.resetWatermark}
     * ended the session while this run was in flight, so it stopped early.
     *
     * The counts cover only what happened before the stop: a delivery already in
     * progress at logout is still counted, but no later entry was sent, no further
     * page was pulled or applied, and the watermark was not written. Absent on a
     * run that went to completion.
     */
    interrupted?: true;
    /**
     * Entries left queued unsent because they belong to somebody other than who
     * is signed in: to anybody while nobody is, or — with
     * {@link OfflineSyncConfig.foreignEntries} `"hold"` — to another principal
     * (see {@link OfflineSyncConfig.getPrincipal}). Absent when zero.
     */
    held?: number;
    /**
     * Entries deleted unsent because they were queued under another principal —
     * or while signed out — and somebody else is signed in now, under the default
     * {@link OfflineSyncConfig.foreignEntries} `"drop"` (see
     * {@link OfflineSyncConfig.getPrincipal}). Absent when zero.
     */
    dropped?: number;
    /**
     * Entries removed without a request of their own because a delivery of the
     * same record already carried them (see {@link OfflineSyncConfig.coalesce}).
     * Absent when zero.
     *
     * With it, `succeeded + failed + deferred + held + dropped + coalesced` still
     * accounts for every entry the run found queued: `succeeded` counts requests,
     * and the entries those requests absorbed are counted here.
     */
    coalesced?: number;
}

/**
 * How queued edits of the same record are folded into one delivery; see
 * {@link OfflineSyncConfig.coalesce}.
 *
 * `true` keeps the newest payload (the record snapshot model). A function
 * receives the payload folded so far and the next one, oldest first, and
 * returns the merged payload — for apps that queue partial patches instead of
 * whole snapshots.
 *
 * @typeParam TPayload - Record snapshot carried by outbox entries.
 */
export type OutboxCoalesce<TPayload> = boolean | ((folded: TPayload, next: TPayload) => TPayload);

/**
 * Coarse lifecycle phase of the sync engine, surfaced through
 * {@link OfflineSync.getState} / {@link OfflineSync.subscribe} for reactive UI.
 *
 * - `"idle"` — nothing in flight and the last run (if any) fully succeeded.
 * - `"syncing"` — a `flush` run is currently in progress.
 * - `"offline"` — the last run was skipped because the device was offline.
 * - `"error"` — the last run left at least one entry queued after a failure.
 */
export type SyncPhase = "idle" | "syncing" | "offline" | "error";

/**
 * Immutable snapshot of the engine's reactive state. A fresh object is emitted
 * to subscribers on every change, so it is safe to use as a
 * `useSyncExternalStore` snapshot (reference equality signals "no change").
 */
export interface SyncState {
    /** Current lifecycle phase. */
    phase: SyncPhase;
    /**
     * Number of queued mutations the session signed in **now** will deliver:
     * its own entries, plus the unstamped ones (no
     * {@link OfflineSyncConfig.getPrincipal}, or queued before it was set).
     *
     * Without `getPrincipal` it is the whole outbox. With it, another
     * principal's entries — and entries queued while signed out, when somebody
     * is signed in — are counted in {@link SyncState.held} instead: on a shared
     * tablet under `foreignEntries: "hold"`, counting them here showed the next
     * technician "3 pending" that no sync of theirs could ever lower (#770).
     * `pending + held` is the outbox length.
     */
    pending: number;
    /**
     * Queued mutations this session will **not** deliver: stamped by another
     * principal (or by nobody, while somebody is signed in). Always `0`
     * without {@link OfflineSyncConfig.getPrincipal}.
     *
     * Under `foreignEntries: "hold"` they wait for their owner; under `"drop"`
     * (the default) the next flush deletes them unsent. Recomputed, like
     * `pending`, on enqueue, after each run and on clear — so after a sign-in,
     * the split reflects the new principal from the next `flush` on.
     */
    held: number;
    /** Summary of the most recent `flush` run, or `null` before the first. */
    lastSummary: SyncRunSummary | null;
    /** Message of the most recent delivery failure, or `null`. */
    lastError: string | null;
    /** Epoch ms of the last non-skipped run, or `null` before the first. */
    lastSyncedAt: number | null;
    /**
     * Bytes of the attachment uploading right now that the server holds. `0`
     * when none is uploading. See {@link OfflineSyncConfig.attachments}.
     */
    uploadedBytes: number;
    /** Size of the attachment uploading right now, or `0` when none is. */
    totalBytes: number;
    /**
     * Bytes of attachments the queued entries still have to upload, summed from
     * {@link OutboxAttachments.list} (each file once). `0` without
     * `attachments`. Recomputed on enqueue, after each run and on clear, and
     * lowered as each upload finishes.
     *
     * Next to `useStorageEstimate()`, it tells the user how much of the
     * device's storage is work that exists nowhere else yet. Counts every
     * owner's entries, held ones included: it measures the device, not the
     * session.
     */
    pendingBytes: number;
    /**
     * Whether the browser made this origin's storage persistent
     * (`navigator.storage.persisted()`), or `null` where the API is missing.
     *
     * Read, never requested: the engine does not call
     * `requestPersistentStorage()`, because Firefox turns it into a permission
     * prompt. Ask at login or install, and use this to warn when there are
     * pending entries in storage the browser may evict — under disk pressure,
     * or after Safari's ~7 days without use outside the home screen.
     */
    persisted: boolean | null;
}

/**
 * Pluggable persistence for the pull watermark (the "changed since" cursor).
 * Pass an object with a `storageKey` to use a `localStorage`-backed default.
 */
export interface WatermarkStore {
    /** Read the current watermark, or `null` when none is stored. */
    get: () => string | null;
    /** Persist a new watermark. */
    set: (value: string) => void;
    /** Drop the watermark (e.g. on logout / account switch). */
    clear: () => void;
}

/**
 * Configuration for {@link createOfflineSync}.
 *
 * The engine owns the outbox, the single-flight flush, the offline guard, the
 * paginated pull loop and the watermark; the three transport callbacks
 * (`deliver`, `pullPage`, `applyRemote`) are where the app plugs in its own
 * endpoints, record shape and conflict resolution.
 *
 * @typeParam TPayload - Record snapshot carried by outbox entries.
 * @typeParam TRemote - Server item shape returned by `pullPage`.
 */
export interface OfflineSyncConfig<TPayload, TRemote> {
    /** IndexedDB database name for the outbox (kept separate per queue). */
    databaseName: string;
    /** Outbox object-store name. Default `"outbox"`. */
    tableName?: string;
    /** Outbox schema version. Default `1`. */
    version?: number;
    /** Prefix for generated entry ids. Default `"outbox"`. */
    idPrefix?: string;
    /**
     * Deliver one queued mutation to the server. Throwing keeps the entry
     * queued (its `attempts`/`lastError` are bumped) for the next run.
     */
    deliver: (entry: OutboxEntry<TPayload>) => Promise<void>;
    /** Fetch one page of the server delta since `since`, from `cursor`. */
    pullPage: (since: string | null, cursor: string | null) => Promise<PullPage<TRemote>>;
    /**
     * Merge one pulled item into the local store. The app owns conflict
     * resolution here (e.g. last-write-wins, keeping newer local pending
     * edits, resolving tombstones and downloading blobs).
     */
    applyRemote: (item: TRemote) => Promise<void>;
    /** Watermark persistence, or `{ storageKey }` for a `localStorage` default. */
    watermark: WatermarkStore | { storageKey: string };
    /** Called after an entry is delivered and acked. */
    onEntryDelivered?: (entry: OutboxEntry<TPayload>) => void | Promise<void>;
    /** Called after an entry fails delivery (it stays queued). */
    onEntryFailed?: (entry: OutboxEntry<TPayload>, error: unknown) => void | Promise<void>;
    /**
     * Connectivity check. Default reads `navigator.onLine` (always online in
     * non-browser environments). When it returns `false`, `flush` is skipped.
     */
    isOnline?: () => boolean;
    /**
     * Broadcast {@link SyncState} across browser tabs of the same origin via a
     * `BroadcastChannel`, so every tab shows a coherent pending count / phase
     * (e.g. one tab flushing drops the badge to zero everywhere). The outbox is
     * already a shared IndexedDB; this only shares the in-memory state. Silently
     * ignored where `BroadcastChannel` is unavailable. Default `false`.
     *
     * When the Web Locks API is available, `flush` is additionally coordinated
     * *across* tabs: only one tab runs at a time and others skip while the lock
     * is held (they pick up the result via the broadcast). Delivery should still
     * be idempotent (upsert by client id). Without Web Locks, `flush` falls back
     * to per-tab single-flight.
     */
    crossTab?: boolean;
    /** Channel name when `crossTab` is on. Default `tempest-sync:${databaseName}`. */
    broadcastChannelName?: string;
    /**
     * Who is signed in right now — a stable, non-secret id such as the user id;
     * `null`/`undefined` when nobody is. Read synchronously when an entry is
     * queued, which stamps it with a one-way fingerprint (`entry.owner`, never
     * the id itself), and again right before each delivery:
     *
     * - same principal → delivered;
     * - nobody signed in now → held: it stays queued and goes out when its owner
     *   signs back in, so a flush fired by the `online` event before login loses
     *   nothing;
     * - anybody else → deleted unsent and counted in `summary.dropped`, because
     *   delivering it would send the previous account's mutation with the next
     *   account's session.
     *
     * `clearOutbox()` on logout already empties the queue; this covers the app
     * that forgets it, or a session that ends without a logout (#531). Entries
     * queued before this option was set carry no stamp and are delivered as
     * before — they are the user's own unsynced edits, and holding them would
     * strand every queue on upgrade.
     *
     * A non-string, non-number value (the `Promise` of an `async` getter) or a
     * getter that throws reads as nobody. Default: no owner binding.
     *
     * What happens to another principal's entry is {@link OfflineSyncConfig.foreignEntries}.
     */
    getPrincipal?: () => string | number | null | undefined;
    /**
     * What a flush does with an entry stamped by somebody other than who is
     * signed in now. Only read with {@link OfflineSyncConfig.getPrincipal}.
     *
     * - `"drop"` (default) — delete it unsent and count it in `summary.dropped`.
     *   Right for a personal device, where the other account's queue would only
     *   pile up.
     * - `"hold"` — leave it queued, counted in `summary.held`, until its owner
     *   signs back in and a flush delivers it with their session. Right for a
     *   shared device (one tablet, several technicians): under `"drop"`, the next
     *   person to sign in and sync erased the previous one's unsent work (#724).
     *   An entry queued while signed out is held too, and goes out only while
     *   nobody is signed in again.
     *
     * Either way the entry never goes out under another session. A held entry —
     * for nobody or for another principal — also holds back the later entries of
     * the **same record**, counted in `summary.deferred`: delivering the next
     * person's edit first would let the held, older snapshot overwrite it on the
     * server when its owner returns. Held entries are counted in
     * `SyncState.held`, not in `SyncState.pending`, `pendingCount()` or
     * `listPending()`, which describe what the signed-in session will deliver;
     * `clearOutbox()` is still what empties the queue, every owner's.
     */
    foreignEntries?: "drop" | "hold";
    /**
     * Fold queued edits of the same record into one delivery. Default `false`:
     * one `deliver` per entry.
     *
     * Without it, ten offline edits of a record are ten requests when the device
     * reconnects, nine of them carrying a snapshot the tenth overwrites. With it,
     * each run of consecutive `create`/`update` entries of a record (same owner
     * stamp) becomes **one** `deliver`:
     *
     * - `op` is the oldest entry's, so `create` followed by `update`s is still a
     *   `create` — a `deliver` that tells them apart keeps working;
     * - `payload` is the newest one with `true`, or the fold of every payload,
     *   oldest first, with a function (see {@link OutboxCoalesce});
     * - `id`, `enqueuedAt`, `attempts` and `lastError` are the oldest entry's, so
     *   an idempotency key derived from `entry.id` stays the same across retries;
     * - on success every folded entry leaves the outbox and is counted in
     *   `summary.coalesced`; on failure only the oldest one has `attempts` bumped
     *   and the rest count as `deferred`.
     *
     * A `delete` is never folded and ends the run: `create`, `update`, `delete`
     * becomes `create` (newest payload) then `delete`, two requests in order.
     * Dropping the pair instead would orphan the record on the server whenever
     * the `create` had landed and only its response was lost.
     *
     * Folding happens when a run delivers, not when `enqueue` writes. An entry
     * queued while its record is being delivered is outside that run's snapshot,
     * so it is delivered next run instead of being deleted with the folded ones —
     * which is what rewriting a queued entry in `enqueue` would risk, against a
     * delivery in flight in this tab or another. `pendingCount()` therefore still
     * counts every entry until the run.
     *
     * The folded delivery goes out at the oldest entry's position, carrying the
     * newest state. Across records the outbox is ordered only as far as each
     * record's own entries (a failing record never holds up the others), so a
     * newer edit of record A that points at record B, created after A was first
     * queued, may reach the server before B. Leave this off when the server
     * enforces that kind of reference on write.
     */
    coalesce?: OutboxCoalesce<TPayload>;
    /**
     * Files an entry depends on — the photos of a visit, say —, uploaded with
     * `createResumableUpload` **before** the entry is delivered. Their URLs
     * reach `deliver` in `entry.attachments`.
     *
     * Uploading inside the delivery is what keeps the order the server needs: a
     * file queued as an outbox entry of its own is a different record, the
     * engine orders only each record's own entries, and a failing record never
     * holds up the others — so the record could reach the server pointing at a
     * file that never arrived. Here the file uploads, or the entry fails:
     *
     * - an upload that is refused, or whose `start()` resolves `null`, fails the
     *   entry like a throwing `deliver` — `attempts` bumped, later entries of the
     *   record deferred, retried next run;
     * - an attachment already uploaded (`uploadedUrl`) is not sent again, and an
     *   interrupted one resumes from its offset (`key` per attachment);
     * - owner checks (`getPrincipal`, `foreignEntries`) and `coalesce` run first,
     *   so a held or dropped entry uploads nothing.
     *
     * The blobs stay in the app's store; the outbox holds no copy. Progress is
     * in {@link SyncState.uploadedBytes}, {@link SyncState.totalBytes} and
     * {@link SyncState.pendingBytes}.
     */
    attachments?: OutboxAttachments<TPayload>;
}

/**
 * Offline-first sync engine: a durable outbox plus a paginated delta pull.
 *
 * @typeParam TPayload - Record snapshot carried by outbox entries.
 */
export interface OfflineSync<TPayload> {
    /**
     * Queue a mutation. Returns the generated entry id.
     *
     * @param op - The mutation kind.
     * @param recordId - Primary key of the affected record.
     * @param payload - Record snapshot (for `create`/`update`).
     */
    enqueue: (op: OutboxOp, recordId: string, payload?: TPayload) => Promise<string>;
    /**
     * Run a full sync (drain the outbox, then pull the delta). Concurrent
     * calls share one in-flight promise, so triggers never overlap.
     *
     * @param trigger - Label for why the run happened. Default `"manual"`.
     */
    flush: (trigger?: SyncTrigger) => Promise<SyncRunSummary>;
    /**
     * Number of queued mutations the session signed in now will deliver — the
     * same number as {@link SyncState.pending}, read from storage right now.
     * Another principal's entries are not counted (see {@link SyncState.held}).
     */
    pendingCount: () => Promise<number>;
    /**
     * The queued mutations the session signed in now will deliver, in FIFO
     * order. Another principal's entries are left out: their payloads are that
     * person's unsynced work, and a "pending changes" screen built on this list
     * would show them to whoever holds the tablet.
     */
    listPending: () => Promise<OutboxEntry<TPayload>[]>;
    /**
     * Drop every queued mutation (e.g. on logout).
     *
     * Also ends the current session for any `flush` already in flight: that run
     * delivers no further entry, pulls and applies nothing more and writes no
     * watermark, and resolves with `interrupted: true`. A `flush` called after this
     * starts a fresh run instead of joining the abandoned one.
     */
    clearOutbox: () => Promise<void>;
    /**
     * Reset the pull watermark (e.g. on logout / account switch).
     *
     * Ends the current session for an in-flight `flush` exactly like
     * {@link OfflineSync.clearOutbox}, so the run cannot write the ended
     * session's watermark back after the reset.
     */
    resetWatermark: () => void;
    /** Read the current reactive {@link SyncState} snapshot synchronously. */
    getState: () => SyncState;
    /**
     * Subscribe to {@link SyncState} changes. The listener fires on every
     * enqueue, flush transition and outbox clear.
     *
     * @param listener - Called with the new snapshot on each change.
     * @returns An unsubscribe function.
     */
    subscribe: (listener: (state: SyncState) => void) => () => void;
    /**
     * Release resources held by the engine — currently the cross-tab
     * `BroadcastChannel` when `crossTab` is enabled. Safe to call when none was
     * opened. Optional in long-lived apps (the channel is reclaimed on tab
     * close); call it in tests and on teardown.
     */
    dispose: () => void;
}

/**
 * Build a `localStorage`-backed {@link WatermarkStore}. Reads/writes are no-ops
 * when `localStorage` is unavailable (SSR / non-browser).
 *
 * @param key - The `localStorage` key.
 * @returns A watermark store persisting to `localStorage`.
 */
function localStorageWatermark(key: string): WatermarkStore {
    const available = typeof localStorage !== "undefined";
    return {
        get: () => (available ? localStorage.getItem(key) : null),
        set: (value: string) => {
            if (available) localStorage.setItem(key, value);
        },
        clear: () => {
            if (available) localStorage.removeItem(key);
        },
    };
}

/**
 * Create an offline-first sync engine over an IndexedDB outbox.
 *
 * The engine drains queued mutations to the server (`deliver`) and pulls the
 * server delta back (`pullPage` + `applyRemote`), advancing a watermark so each
 * run only fetches what changed. `flush` is single-flight and skips cleanly
 * while offline; failed deliveries stay queued with their attempt count bumped.
 *
 * Dexie is an **optional peer dependency** (via {@link createOfflineStore}) —
 * install it (`npm i dexie`) when you use this engine.
 *
 * @typeParam TPayload - Record snapshot carried by outbox entries.
 * @typeParam TRemote - Server item shape returned by `pullPage`.
 * @param config - Transport callbacks + outbox/watermark configuration.
 * @returns The sync handle (`enqueue`, `flush`, `pendingCount`, …).
 *
 * @example
 * const sync = createOfflineSync<Note, NoteDto>({
 *     databaseName: "NotesOutbox",
 *     watermark: { storageKey: "notes.watermark" },
 *     deliver: async (entry) => {
 *         if (entry.op === "delete") return api.remove(entry.recordId);
 *         await api.upsert(entry.recordId, entry.payload!);
 *     },
 *     pullPage: async (since, cursor) => {
 *         const page = await api.changes(since, cursor);
 *         return { items: page.items, nextCursor: page.next, serverTime: page.now };
 *     },
 *     applyRemote: async (dto) => {
 *         if (dto.deleted) return localStore.delete(dto.id);
 *         await localStore.put(fromDto(dto));
 *     },
 * });
 * await sync.enqueue("create", note.id, note);
 * await sync.flush("after-mutation");
 */
export function createOfflineSync<TPayload = unknown, TRemote = unknown>(
    config: OfflineSyncConfig<TPayload, TRemote>,
): OfflineSync<TPayload> {
    const outbox = createOfflineStore<OutboxEntry<TPayload>, string>({
        databaseName: config.databaseName,
        version: config.version ?? 1,
        tableName: config.tableName ?? "outbox",
        indexes: "&id, recordId, enqueuedAt",
        keyPath: "id",
    });

    const watermark: WatermarkStore =
        "get" in config.watermark
            ? config.watermark
            : localStorageWatermark(config.watermark.storageKey);

    const idPrefix = config.idPrefix ?? "outbox";
    const isOnline =
        config.isOnline ?? (() => (typeof navigator !== "undefined" ? navigator.onLine : true));

    const { getPrincipal, foreignEntries = "drop" } = config;

    /**
     * Fingerprint whoever `getPrincipal` says is signed in.
     *
     * @param principal - The app's principal getter.
     * @returns The fingerprint, or `null` for nobody, a non-identity value or a
     *   getter that throws.
     */
    function currentOwner(principal: () => unknown): string | null {
        try {
            return ownerFingerprint("p", principal());
        } catch {
            return null;
        }
    }

    /**
     * What the current session may do with an entry, by its owner stamp.
     *
     * @param entry - The queued entry.
     * @returns `"deliver"`, `"hold"` (nobody signed in, or someone else under
     *   `foreignEntries: "hold"`) or `"drop"` (someone else, by default).
     */
    function ownership(entry: OutboxEntry<TPayload>): "deliver" | "hold" | "drop" {
        if (!getPrincipal || entry.owner === undefined) return "deliver";
        const owner = currentOwner(getPrincipal);
        if (owner === entry.owner) return "deliver";
        return owner === null || foreignEntries === "hold" ? "hold" : "drop";
    }

    /**
     * The entries the session signed in now will deliver — what `ownership`
     * calls `"deliver"`, with the principal read once for the whole list.
     *
     * @param entries - Queued entries.
     * @returns The deliverable ones, in the given order.
     */
    function ownEntries(entries: OutboxEntry<TPayload>[]): OutboxEntry<TPayload>[] {
        if (!getPrincipal) return entries;
        const owner = currentOwner(getPrincipal);
        return entries.filter((entry) => entry.owner === undefined || entry.owner === owner);
    }

    let inflight: Promise<SyncRunSummary> | null = null;
    let generation = 0;

    const listeners = new Set<(state: SyncState) => void>();
    let state: SyncState = {
        phase: "idle",
        pending: 0,
        held: 0,
        lastSummary: null,
        lastError: null,
        lastSyncedAt: null,
        uploadedBytes: 0,
        totalBytes: 0,
        pendingBytes: 0,
        persisted: null,
    };

    const crossTab = config.crossTab === true;
    const channelName = config.broadcastChannelName ?? `tempest-sync:${config.databaseName}`;
    const channel: BroadcastChannel | null =
        crossTab && typeof BroadcastChannel !== "undefined"
            ? new BroadcastChannel(channelName)
            : null;
    let closed = false;

    function notify(): void {
        for (const listener of listeners) listener(state);
    }

    function setState(patch: Partial<SyncState>): void {
        state = { ...state, ...patch };
        notify();
        if (channel && !closed) channel.postMessage(state);
    }

    if (channel) {
        channel.onmessage = (event: MessageEvent<SyncState>) => {
            if (closed) return;
            state = event.data;
            notify();
        };
    }

    /**
     * Re-read the queue split into the session's own entries (`pending`) and
     * everybody else's (`held`), the bytes its attachments still need and the
     * storage persistence flag, and publish them in one state change.
     *
     * Without `getPrincipal` or `attachments` it only counts, as before #770:
     * every entry is the session's, and nothing needs the records themselves.
     */
    async function refreshPending(): Promise<void> {
        if (!getPrincipal && !config.attachments) {
            const pending = await outbox.count();
            setState({ pending, held: 0, persisted: await readStoragePersisted() });
            return;
        }
        const queue = await outbox.list(undefined, { orderBy: "enqueuedAt" });
        const pending = ownEntries(queue).length;
        const pendingBytes = config.attachments
            ? await pendingAttachmentBytes(config.attachments, queue)
            : 0;
        setState({
            pending,
            held: queue.length - pending,
            pendingBytes,
            persisted: await readStoragePersisted(),
        });
    }

    /**
     * Upload the entry's pending attachments and return the entry `deliver`
     * receives, with `attachments` set.
     *
     * @param entry - The (folded) entry about to be delivered.
     * @param runGeneration - The session the run started under.
     * The run counts as current only while its session is (see `endSession`)
     * **and** the entry still belongs to whoever is signed in (see `ownership`),
     * re-read after every await of the attachment phase. Up to 0.93.0 only the
     * session was, so a principal switch during the upload window — another tab,
     * or a sign-in after an expired session without `resetWatermark()` — sent
     * the remaining files and then the entry under the next account, or with no
     * session at all (security audit run-19). The engine's `getPrincipal` also
     * binds each upload whose options name no principal of their own, so a
     * switch mid-file stops that file instead of finishing it as the next
     * account.
     *
     * @returns The entry to deliver, or `null` when the session ended or the
     *   entry stopped being the signed-in principal's mid-upload.
     */
    async function withAttachments(
        entry: OutboxEntry<TPayload>,
        runGeneration: number,
    ): Promise<OutboxEntry<TPayload> | null> {
        if (!config.attachments) return entry;
        try {
            const refs = await uploadEntryAttachments(config.attachments, entry, {
                isCurrent: () => generation === runGeneration && ownership(entry) === "deliver",
                getPrincipal,
                onProgress: (uploadedBytes, totalBytes) => setState({ uploadedBytes, totalBytes }),
                onUploaded: (bytes) =>
                    setState({
                        uploadedBytes: 0,
                        totalBytes: 0,
                        pendingBytes: Math.max(0, state.pendingBytes - bytes),
                    }),
            });
            return refs === null ? null : { ...entry, attachments: refs };
        } finally {
            if (state.totalBytes !== 0) setState({ uploadedBytes: 0, totalBytes: 0 });
        }
    }

    /**
     * End the current session: every run started before this call is fenced off.
     *
     * Runs capture `generation` when they start and re-check it after every
     * `await`, so the next step of a run started under the previous user — the
     * next `deliver`, the next `pullPage`, an `applyRemote`, the watermark write —
     * never executes under the next user's session. The await already pending (a
     * `deliver` in flight) cannot be recalled; it was issued under the old session
     * and is only bookkept.
     *
     * Detaching `inflight` is what lets the next session's `flush` start its own
     * run instead of joining the abandoned one, which would hand the new user a
     * summary of the old user's queue and leave their own entries waiting. The
     * phase drops back to `"idle"` because nothing of the current session is
     * syncing any more.
     */
    function endSession(): void {
        generation += 1;
        if (inflight) {
            inflight = null;
            setState({ phase: "idle" });
        }
    }

    /**
     * Leave an entry the signed-in principal does not own unsent, per
     * {@link OfflineSyncConfig.foreignEntries}: held entries stay queued and
     * block the later entries of their record; dropped ones are deleted.
     *
     * @param verdict - What `ownership` decided for the entry.
     * @param queued - The queued members of the delivery group.
     * @param summary - Mutated with the `held`/`dropped` count.
     * @param blocked - Records whose later entries must wait.
     */
    async function setAside(
        verdict: "hold" | "drop",
        queued: OutboxEntry<TPayload>[],
        summary: SyncRunSummary,
        blocked: Set<string>,
    ): Promise<void> {
        if (verdict === "hold") {
            summary.held = (summary.held ?? 0) + queued.length;
            blocked.add(queued[0].recordId);
            return;
        }
        await outbox.raw.bulkDelete(queued.map((member) => member.id));
        summary.dropped = (summary.dropped ?? 0) + queued.length;
    }

    /**
     * Drain the outbox in `enqueuedAt` order, one record at a time.
     *
     * Once an entry for a record fails, the remaining entries **for that record**
     * are left untried this run. `enqueuedAt` is a FIFO guarantee the engine goes
     * out of its way to keep (see `nextEnqueuedAt`), precisely because delivering
     * an `update` before the `create` it depends on is wrong — and continuing past
     * a failure broke exactly that guarantee. With a `PUT` upsert `deliver`, which
     * is the usual shape, the server would create the record from the *update*
     * payload and the retried `create` would then overwrite it with the older
     * snapshot: the user's edit disappears with nothing reported.
     *
     * Skipping is per record, not per run. Records are independent, so a record
     * the server is rejecting must not hold up every other pending change.
     *
     * The entry list is a snapshot, so before each `deliver` the run checks that
     * its session is still current (see `endSession`) and that the entry is still
     * in the outbox — another tab sharing the IndexedDB may have cleared it on
     * logout. With `getPrincipal`, the entry's owner stamp is checked at the same
     * point (see `ownership`), and again after every await of the attachment
     * phase and right before `deliver`: an entry that is not the current principal's is
     * deleted unsent or stays queued, per `foreignEntries`. A dropped entry blocks
     * nothing, since it will never be delivered; a held one blocks the later
     * entries of its record, exactly like a failure, because it will be delivered
     * later and must not land after them. A delivery already in progress when the
     * session ended still has its
     * row deleted or its attempt bumped, because that outcome is true for the
     * server; its `onEntryDelivered`/`onEntryFailed` callback is not fired, since
     * it would act on the next user's local state.
     *
     * With {@link OfflineSyncConfig.coalesce} the loop walks delivery groups
     * instead of single entries (see `groupForDelivery`); every rule above applies
     * to the group as one entry, and the counts still cover each queued entry.
     *
     * @param summary - Mutated with the per-entry outcome counts.
     * @param runGeneration - The session the run started under.
     * @returns `false` when the session ended mid-drain and the run must stop.
     */
    async function push(summary: SyncRunSummary, runGeneration: number): Promise<boolean> {
        const entries = await outbox.list(undefined, { orderBy: "enqueuedAt" });
        const blocked = new Set<string>();
        for (const group of groupForDelivery(entries)) {
            if (blocked.has(group[0].recordId)) {
                summary.deferred += group.length;
                continue;
            }
            const queued: OutboxEntry<TPayload>[] = [];
            for (const member of group) {
                if (await outbox.get(member.id)) queued.push(member);
            }
            if (generation !== runGeneration) return false;
            if (queued.length === 0) continue;
            const entry = foldEntries(queued);
            const ids = queued.map((member) => member.id);
            const verdict = ownership(entry);
            if (verdict !== "deliver") {
                await setAside(verdict, queued, summary, blocked);
                continue;
            }
            try {
                const delivered = await withAttachments(entry, runGeneration);
                if (generation !== runGeneration) return false;
                const settled = ownership(entry);
                if (delivered === null || settled !== "deliver") {
                    await setAside(settled === "drop" ? "drop" : "hold", queued, summary, blocked);
                    continue;
                }
                await config.deliver(delivered);
                await outbox.raw.bulkDelete(ids);
                summary.succeeded += 1;
                if (queued.length > 1) {
                    summary.coalesced = (summary.coalesced ?? 0) + queued.length - 1;
                }
                if (generation !== runGeneration) return false;
                await config.onEntryDelivered?.(entry);
            } catch (cause) {
                const message = cause instanceof Error ? cause.message : "delivery failed";
                await outbox.update(entry.id, {
                    attempts: entry.attempts + 1,
                    lastError: message,
                } as Partial<OutboxEntry<TPayload>>);
                blocked.add(entry.recordId);
                summary.failed += 1;
                summary.deferred += queued.length - 1;
                summary.lastError = message;
                if (generation !== runGeneration) return false;
                await config.onEntryFailed?.(entry, cause);
            }
        }
        return generation === runGeneration;
    }

    /**
     * Split the queue snapshot into delivery groups, in queue order.
     *
     * Without {@link OfflineSyncConfig.coalesce} every entry is its own group.
     * With it, a `create`/`update` joins the open group of its record when that
     * group has the same owner stamp; a `delete` always starts a group of its own
     * and closes the record's open group, so nothing queued after it is folded
     * into anything queued before it. A group is delivered at its oldest entry's
     * position.
     *
     * @param entries - The outbox snapshot in `enqueuedAt` order.
     * @returns The groups, each non-empty and ordered oldest first.
     */
    function groupForDelivery(entries: OutboxEntry<TPayload>[]): OutboxEntry<TPayload>[][] {
        if (!config.coalesce) return entries.map((entry) => [entry]);
        const groups: OutboxEntry<TPayload>[][] = [];
        const open = new Map<string, OutboxEntry<TPayload>[]>();
        for (const entry of entries) {
            const group = open.get(entry.recordId);
            if (entry.op !== "delete" && group && group[0].owner === entry.owner) {
                group.push(entry);
                continue;
            }
            const fresh = [entry];
            groups.push(fresh);
            if (entry.op === "delete") open.delete(entry.recordId);
            else open.set(entry.recordId, fresh);
        }
        return groups;
    }

    /**
     * The single entry a delivery group is sent as: the oldest entry, carrying
     * the folded payload (see {@link OfflineSyncConfig.coalesce}). Entries
     * without a payload are skipped by the fold.
     *
     * @param group - Entries still queued, oldest first.
     * @returns The entry handed to `deliver`.
     */
    function foldEntries(group: OutboxEntry<TPayload>[]): OutboxEntry<TPayload> {
        if (group.length === 1) return group[0];
        const merge =
            typeof config.coalesce === "function"
                ? config.coalesce
                : (_folded: TPayload, next: TPayload): TPayload => next;
        let payload: TPayload | undefined;
        for (const member of group) {
            if (member.payload === undefined) continue;
            payload = payload === undefined ? member.payload : merge(payload, member.payload);
        }
        return { ...group[0], payload };
    }

    /**
     * Pull the server delta page by page, then advance the watermark.
     *
     * Checks the session (see `endSession`) before every `applyRemote`, before the
     * next `pullPage` and before the watermark write: a page fetched under the
     * previous user is never merged into the local store after logout, the next
     * page is never requested with the previous user's cursor, and
     * `resetWatermark()` is never undone by the run it was meant to end.
     *
     * @param runGeneration - The session the run started under.
     * @returns `false` when the session ended mid-pull and the run stopped.
     */
    async function pull(runGeneration: number): Promise<boolean> {
        const since = watermark.get();
        let cursor: string | null = null;
        let serverTime: string | null;
        do {
            const page = await config.pullPage(since, cursor);
            for (const item of page.items) {
                if (generation !== runGeneration) return false;
                await config.applyRemote(item);
            }
            if (generation !== runGeneration) return false;
            cursor = page.nextCursor;
            serverTime = page.serverTime;
        } while (cursor);
        if (serverTime) watermark.set(serverTime);
        return true;
    }

    /**
     * One push-then-pull pass, stopped early when the session it belongs to ends.
     *
     * @param trigger - What asked for this run, carried into the summary.
     * @param runGeneration - The session captured when `flush` was called, not
     *   when the pass starts: with Web Locks the pass can start after a logout that
     *   happened while the lock was being granted, and must not adopt the new
     *   session.
     * @returns The run summary, with `interrupted: true` when the session ended.
     */
    async function runOnce(trigger: SyncTrigger, runGeneration: number): Promise<SyncRunSummary> {
        const startedAt = Date.now();
        const summary: SyncRunSummary = {
            trigger,
            succeeded: 0,
            failed: 0,
            deferred: 0,
            durationMs: 0,
            skipped: false,
            lastError: null,
        };
        if (!isOnline()) {
            summary.skipped = true;
            summary.durationMs = Date.now() - startedAt;
            return summary;
        }
        const completed = (await push(summary, runGeneration)) && (await pull(runGeneration));
        if (!completed) summary.interrupted = true;
        summary.durationMs = Date.now() - startedAt;
        return summary;
    }

    /**
     * Run one sync pass, serialized across tabs when possible.
     *
     * With `crossTab` on and the Web Locks API available, the pass is wrapped in
     * an `ifAvailable` lock request: whichever tab holds the lock runs, and the
     * others get `null` back instead of duplicating the work — their `SyncState`
     * catches up through the `BroadcastChannel`. The no-op summary keeps
     * `skipped: false` on purpose: `skipped` means "device offline" (it maps to
     * `phase: "offline"`), which is not what happened here. Falls back to a plain
     * per-tab run when `crossTab` is off or Web Locks is missing.
     *
     * @param trigger - What asked for this run, carried into the summary.
     * @param runGeneration - The session the run belongs to (see `runOnce`).
     * @returns The run summary, or an empty summary when another tab held the lock.
     */
    async function runGuarded(
        trigger: SyncTrigger,
        runGeneration: number,
    ): Promise<SyncRunSummary> {
        const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
        if (!crossTab || !locks) return runOnce(trigger, runGeneration);
        const result = await locks.request(
            `${channelName}:flush`,
            { ifAvailable: true },
            async (lock) => (lock ? runOnce(trigger, runGeneration) : null),
        );
        return (
            result ?? {
                trigger,
                succeeded: 0,
                failed: 0,
                deferred: 0,
                durationMs: 0,
                skipped: false,
                lastError: null,
            }
        );
    }

    void refreshPending();

    let lastEnqueuedAt = 0;

    /**
     * Timestamp for a new outbox entry, guaranteed to be strictly greater than
     * the previous one.
     *
     * `enqueuedAt` is the sort key for both `listPending()` and the delivery loop
     * in `flush()`. A plain `Date.now()` ties whenever two mutations are queued
     * within the same millisecond — which is normal in a burst — and a tie leaves
     * the order to the index, so a `create` could be delivered *after* the
     * `update` that depends on it. Advancing by 1ms on a tie keeps the queue FIFO
     * at the cost of a timestamp that can run a few milliseconds ahead of the wall
     * clock during a burst.
     *
     * Scope: this is per engine instance. Two tabs enqueueing in the same
     * millisecond can still tie; cross-tab FIFO would need a persisted sequence,
     * and the delivery loop is already single-flight across tabs via Web Locks.
     */
    function nextEnqueuedAt(): number {
        const now = Date.now();
        lastEnqueuedAt = now > lastEnqueuedAt ? now : lastEnqueuedAt + 1;
        return lastEnqueuedAt;
    }

    return {
        async enqueue(op, recordId, payload) {
            const entry: OutboxEntry<TPayload> = {
                id: randomId(idPrefix),
                op,
                recordId,
                enqueuedAt: nextEnqueuedAt(),
                attempts: 0,
                payload,
            };
            if (getPrincipal) entry.owner = currentOwner(getPrincipal);
            await outbox.put(entry);
            await refreshPending();
            return entry.id;
        },
        flush(trigger: SyncTrigger = "manual") {
            if (!inflight) {
                setState({ phase: "syncing" });
                const runGeneration = generation;
                const run: Promise<SyncRunSummary> = runGuarded(trigger, runGeneration)
                    .then(async (summary) => {
                        await refreshPending();
                        if (generation !== runGeneration) return summary;
                        setState({
                            phase: summary.skipped
                                ? "offline"
                                : summary.failed > 0
                                  ? "error"
                                  : "idle",
                            lastSummary: summary,
                            lastError: summary.lastError,
                            lastSyncedAt: summary.skipped ? state.lastSyncedAt : Date.now(),
                        });
                        return summary;
                    })
                    .finally(() => {
                        if (inflight === run) inflight = null;
                    });
                inflight = run;
            }
            return inflight;
        },
        async pendingCount() {
            if (!getPrincipal) return outbox.count();
            return ownEntries(await outbox.list()).length;
        },
        async listPending() {
            return ownEntries(await outbox.list(undefined, { orderBy: "enqueuedAt" }));
        },
        async clearOutbox() {
            endSession();
            await outbox.clear();
            await refreshPending();
        },
        resetWatermark() {
            endSession();
            watermark.clear();
        },
        getState() {
            return state;
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        dispose() {
            closed = true;
            channel?.close();
        },
    };
}
