import Dexie, { type Collection, type IndexableType, type Table, type UpdateSpec } from "dexie";
import { isQuotaExceededError, StorageFullError } from "./storage-full-error";

/**
 * Owner argument that reaches the records of **every** owner of a store with
 * `ownerField`.
 *
 * A store with `ownerField` refuses a missing owner (`undefined`, `null` or
 * `""`) on every scoped method — `list`, `listBy`, `count`, `countBy`,
 * `clear`, `clearBy` and `updateMany` reject with a `TypeError`. Before
 * 0.102.0 a missing owner silently meant "all owners": on a tablet shared by
 * several technicians, `list(session?.userId)` read while nobody was signed in
 * returned everybody's records, and `clear(session?.userId)` on logout wiped
 * everybody's unsynced work (#780). Acting on every owner is now something the
 * caller writes on purpose, with this constant.
 *
 * Ignored, like any owner, by a store without `ownerField`.
 *
 * @example
 * await photos.clear(ALL_OWNERS); // wipe the device, every technician
 */
export const ALL_OWNERS: unique symbol = /* @__PURE__ */ Symbol.for(
    "tempest-react-sdk.offline.all-owners",
);

/**
 * Owner argument of the scoped {@link OfflineStore} methods: one owner's id, or
 * {@link ALL_OWNERS} for every owner.
 */
export type OwnerScope = string | typeof ALL_OWNERS;

export interface OfflineStoreConfig<TItem> {
    /** IndexedDB database name. */
    databaseName: string;
    /** Schema version. Bump when changing indexes; pair with a migration if needed. */
    version: number;
    /** Object-store name. */
    tableName: string;
    /**
     * Dexie index definition for the table. Use `&` for the primary key
     * (unique), e.g. `"&id, owner_id, created_at"`. See Dexie docs for the
     * full syntax.
     */
    indexes: string;
    /** Property used as the primary key (default: `"id"`). */
    keyPath?: keyof TItem & string;
    /**
     * Optional owner scoping. When set, every read/write method honors the
     * `owner` argument and persists it on each record (e.g. multi-tenant
     * notifications keyed by `user_id`).
     *
     * Fail-closed: with `ownerField`, the scoped methods (`list`, `listBy`,
     * `count`, `countBy`, `clear`, `clearBy`, `updateMany`, and `get` given an
     * owner) reject a missing owner with a `TypeError` instead of reaching every
     * owner's records; pass {@link ALL_OWNERS} to mean every owner.
     */
    ownerField?: keyof TItem & string;
}

export interface ListOptions<TItem> {
    /** Property to order by. Default: `keyPath`. */
    orderBy?: keyof TItem & string;
    /** Reverse the ordering. Default: false. */
    reverse?: boolean;
    /** Maximum number of items to return. */
    limit?: number;
    /** Skip this many items from the start of the result set. */
    offset?: number;
    /** Custom predicate applied after the index query. */
    filter?: (item: TItem) => boolean;
}

/**
 * Typed surface over one IndexedDB table.
 *
 * Every write (`put`, `bulkPut`, `update`, `updateMany`, `delete`, `clear`,
 * `clearBy`) rejects with {@link StorageFullError} when the browser refuses it
 * for lack of space; any other error passes through unchanged. `raw` and `db`
 * are Dexie itself and are not converted.
 *
 * With `ownerField`, every method taking an {@link OwnerScope} rejects with a
 * `TypeError` when the owner is missing (`undefined`, `null`, `""`): pass the
 * signed-in user's id, or {@link ALL_OWNERS} to act on every owner on purpose.
 * `get` is scoped only when given an owner (see {@link OfflineStore.get});
 * `update` and `delete` address one record by primary key and are not
 * owner-scoped.
 */
export interface OfflineStore<TItem, TKey extends string | number> {
    /** Insert or replace a record. */
    put: (item: TItem, owner?: string) => Promise<TKey>;
    /** Insert or replace multiple records in a single transaction. */
    bulkPut: (items: TItem[], owner?: string) => Promise<TKey>;
    /**
     * Fetch one record by its primary key — scoped to `owner` when one is passed.
     *
     * `get(key)` reads by key alone, whoever owns the record: right where the
     * caller already decided who may see it (the sync engine delivering an
     * outbox entry, a lookup that checks for a collision). A screen showing a
     * record to the signed-in user passes the owner, `get(key, userId)`: a
     * record of another owner then resolves `undefined`, as if it were not on
     * the device. Without it, on a tablet shared by several technicians, the
     * route `/visits/<id>` opened by B from the browser history showed A's visit
     * (reproduced in #896).
     *
     * Passing the second argument opts into the fail-closed rule of the scoped
     * methods: with `ownerField`, a missing owner (`undefined`, `null`, `""`)
     * rejects with `TypeError`, so `get(id, session?.userId)` read while nobody
     * is signed in does not fall back to the unscoped read. {@link ALL_OWNERS}
     * reads by key alone; a store without `ownerField` ignores the owner.
     *
     * @param key - The primary key.
     * @param owner - Owner the record must belong to, or {@link ALL_OWNERS}.
     * @returns The record, or `undefined` when there is none — or, with an
     *   owner, when it belongs to someone else.
     */
    get: {
        (key: TKey): Promise<TItem | undefined>;
        (key: TKey, owner: OwnerScope | null | undefined): Promise<TItem | undefined>;
    };
    /**
     * List records, scoped to `owner` when `ownerField` is configured.
     *
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @param options - Ordering, paging and an extra predicate.
     * @returns The records; `[]` when none match.
     */
    list: (owner?: OwnerScope, options?: ListOptions<TItem>) => Promise<TItem[]>;
    /**
     * List the records whose `index` equals `value`, through the IndexedDB index
     * rather than a scan, and still scoped to `owner` when `ownerField` is set.
     *
     * `list(owner, { filter })` reaches the same records, but it reads and
     * deserializes **every** record of the owner to keep the matching ones — 1000
     * predicate calls for 20 photos of one visit, in the measurement of #728. The
     * other shortcut, `raw.where(index).equals(value)`, uses the index but drops
     * the owner scope, so it returns another user's records on a shared device.
     * This method takes the index and then applies the owner check to the hits.
     *
     * @param index - A property declared as an index in the store's `indexes`;
     *   an undeclared one rejects with Dexie's `SchemaError`.
     * @param value - The value the index must equal.
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @param options - Ordering, paging and an extra predicate, as in `list`.
     * @returns The matching records; `[]` when none match.
     */
    listBy: <TIndex extends keyof TItem & string>(
        index: TIndex,
        value: TItem[TIndex],
        owner?: OwnerScope,
        options?: ListOptions<TItem>,
    ) => Promise<TItem[]>;
    /**
     * Count the records whose `index` equals `value`, through the index and
     * scoped to `owner` like {@link OfflineStore.listBy}.
     *
     * The other ways to get this number either read every record of the owner
     * (`(await list(owner, { filter })).length`) or drop the owner scope
     * (`raw.where(index).equals(value).count()`), which counts another user's
     * records on a shared device.
     *
     * @param index - A property declared as an index in the store's `indexes`;
     *   an undeclared one rejects with Dexie's `SchemaError`.
     * @param value - The value the index must equal.
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @returns How many records match; `0` when none do.
     */
    countBy: <TIndex extends keyof TItem & string>(
        index: TIndex,
        value: TItem[TIndex],
        owner?: OwnerScope,
    ) => Promise<number>;
    /**
     * Delete the records whose `index` equals `value`, through the index and
     * scoped to `owner` like {@link OfflineStore.listBy} — e.g. one technician's
     * photos of a visit once they synced, leaving the other technicians' photos
     * of the same visit alone.
     *
     * @param index - A property declared as an index in the store's `indexes`;
     *   an undeclared one rejects with Dexie's `SchemaError`.
     * @param value - The value the index must equal.
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @returns How many records were deleted.
     */
    clearBy: <TIndex extends keyof TItem & string>(
        index: TIndex,
        value: TItem[TIndex],
        owner?: OwnerScope,
    ) => Promise<number>;
    /** Partial update by primary key. Returns the number of records changed. */
    update: (key: TKey, changes: Partial<TItem>) => Promise<number>;
    /**
     * Apply a modification to every record of `owner`.
     *
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @param changes - The properties to set.
     * @returns How many records changed.
     */
    updateMany: (owner: OwnerScope | undefined, changes: Partial<TItem>) => Promise<number>;
    /** Delete one record by primary key. */
    delete: (key: TKey) => Promise<void>;
    /**
     * Delete every record of `owner`, or the entire table without `ownerField`.
     *
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     */
    clear: (owner?: OwnerScope) => Promise<void>;
    /**
     * Count the records of `owner`, or of the entire table without `ownerField`.
     *
     * @param owner - Owner to scope to, or {@link ALL_OWNERS}; required with
     *   `ownerField` (a missing one rejects with `TypeError`), ignored without.
     * @returns How many records there are.
     */
    count: (owner?: OwnerScope) => Promise<number>;
    /** Raw Dexie table for advanced queries. */
    raw: Table<TItem, TKey>;
    /** Underlying Dexie instance. */
    db: Dexie;
}

class GenericDb<TItem, TKey extends string | number> extends Dexie {
    store!: Table<TItem, TKey>;

    constructor(name: string, version: number, tableName: string, indexes: string) {
        super(name);
        this.version(version).stores({ [tableName]: indexes });
        this.store = this.table<TItem, TKey>(tableName);
    }
}

/**
 * Build a typed IndexedDB-backed store using Dexie. Optionally scope every
 * operation by an `ownerField` (useful for multi-user SSE history, drafts,
 * cache per workspace, etc.).
 *
 * Dexie is an **optional peer dependency** — install it (`npm i dexie`) only
 * when your app needs offline storage.
 *
 * @example
 * type Note = { id: string; owner_id: string; text: string; created_at: string };
 * const notes = createOfflineStore<Note, string>({
 *     databaseName: "TempestNotes",
 *     version: 1,
 *     tableName: "notes",
 *     indexes: "&id, owner_id, created_at",
 *     ownerField: "owner_id",
 * });
 * await notes.put({ id: "n1", owner_id: "u1", text: "hi", created_at: "2026-12-06T12:00:00Z" }, "u1");
 * const mine = await notes.list("u1", { orderBy: "created_at", reverse: true });
 */
export function createOfflineStore<TItem, TKey extends string | number = string>(
    config: OfflineStoreConfig<TItem>,
): OfflineStore<TItem, TKey> {
    const { databaseName, version, tableName, indexes } = config;
    const db = new GenericDb<TItem, TKey>(databaseName, version, tableName, indexes);
    return buildStore<TItem, TKey>(db, db.store, config);
}

/**
 * Wrap an existing Dexie table in the {@link OfflineStore} surface.
 *
 * Split out so a store can be built over a table this function did not create,
 * which is what lets {@link createOfflineDatabase} place several stores on one
 * database rather than one database per table.
 *
 * @param db - The Dexie instance owning the table.
 * @param table - The table to wrap.
 * @param config - Key path and owner scoping for this table.
 * @returns The store surface bound to that table.
 */
export function buildStore<TItem, TKey extends string | number = string>(
    db: Dexie,
    table: Table<TItem, TKey>,
    config: Pick<OfflineStoreConfig<TItem>, "keyPath" | "ownerField">,
): OfflineStore<TItem, TKey> {
    const { keyPath = "id", ownerField } = config;

    function withOwner(item: TItem, owner?: string): TItem {
        if (!ownerField || !owner) return item;
        return { ...item, [ownerField]: owner } as TItem;
    }

    /**
     * Apply the {@link ListOptions} to a collection already narrowed by an index.
     *
     * @param base - The collection to read.
     * @param options - Ordering, paging and the extra predicate.
     * @returns The records, ordered and paged.
     */
    async function read(
        base: Collection<TItem, TKey>,
        options: ListOptions<TItem>,
    ): Promise<TItem[]> {
        const { orderBy = keyPath, reverse = false, limit, offset, filter } = options;

        const collection = filter ? base.filter(filter) : base;

        let items =
            orderBy === keyPath ? await collection.toArray() : await collection.sortBy(orderBy);

        if (reverse) items = items.reverse();
        if (offset) items = items.slice(offset);
        if (typeof limit === "number") items = items.slice(0, limit);
        return items;
    }

    /**
     * Resolve the owner argument of a scoped method, failing closed.
     *
     * @param method - The method name, for the error message.
     * @param owner - What the caller passed.
     * @returns The owner to filter by, or `null` for every record (no
     *   `ownerField`, or {@link ALL_OWNERS}).
     * @throws TypeError when the store has `ownerField` and `owner` is missing
     *   (`undefined`, `null`, `""` or any non-string), since reaching every
     *   owner by omission is the shared-device leak of #780.
     */
    function scopeOf(method: string, owner: OwnerScope | null | undefined): string | null {
        if (!ownerField || owner === ALL_OWNERS) return null;
        if (typeof owner === "string" && owner !== "") return owner;
        throw new TypeError(
            `OfflineStore.${method}: owner ${JSON.stringify(owner)} for "${ownerField}"; pass a user id, or ALL_OWNERS for every owner`,
        );
    }

    /**
     * The records of one owner, through the owner index.
     *
     * @param owner - The scope resolved by `scopeOf`.
     * @returns The collection; the whole table for `null`.
     */
    function ofOwner(owner: string | null): Collection<TItem, TKey> {
        return owner === null || !ownerField
            ? table.toCollection()
            : table.where(ownerField).equals(owner);
    }

    /**
     * The records whose `index` equals `value`, through that index, with the
     * owner check applied to the hits.
     *
     * @param index - The indexed property.
     * @param value - The value it must equal.
     * @param owner - The scope resolved by `scopeOf`.
     * @returns The collection.
     */
    function byIndex(index: string, value: unknown, owner: string | null): Collection<TItem, TKey> {
        const hits = table.where(index).equals(value as IndexableType);
        if (owner === null || !ownerField) return hits;
        return hits.filter((item) => (item as Record<string, unknown>)[ownerField] === owner);
    }

    /**
     * Run one write and turn a refusal for lack of space into
     * {@link StorageFullError}.
     *
     * Chromium enforces the quota when the transaction commits, so the write
     * rejects with Dexie's `AbortError` wrapping the `QuotaExceededError`;
     * {@link isQuotaExceededError} recognises that and the other shapes. Any
     * other error is rethrown as it came.
     *
     * @param write - Starts the write.
     * @returns What the write resolved with.
     */
    async function guarded<T>(write: () => PromiseLike<T>): Promise<T> {
        try {
            return await write();
        } catch (error) {
            if (isQuotaExceededError(error)) throw new StorageFullError(error);
            throw error;
        }
    }

    return {
        put: (item, owner) => guarded(() => table.put(withOwner(item, owner)) as Promise<TKey>),
        bulkPut: (items, owner) =>
            guarded(
                () => table.bulkPut(items.map((item) => withOwner(item, owner))) as Promise<TKey>,
            ),
        get: async (key: TKey, ...scope: Array<OwnerScope | null | undefined>) => {
            if (scope.length === 0) return table.get(key);
            const owner = scopeOf("get", scope[0]);
            const item = await table.get(key);
            if (owner === null || item === undefined || !ownerField) return item;
            return (item as Record<string, unknown>)[ownerField] === owner ? item : undefined;
        },
        list: async (owner, options = {}) => read(ofOwner(scopeOf("list", owner)), options),
        listBy: async (index, value, owner, options = {}) =>
            read(byIndex(index, value, scopeOf("listBy", owner)), options),
        countBy: async (index, value, owner) =>
            byIndex(index, value, scopeOf("countBy", owner)).count(),
        clearBy: async (index, value, owner) => {
            const collection = byIndex(index, value, scopeOf("clearBy", owner));
            return guarded(() => collection.delete());
        },
        update: (key, changes) => guarded(() => table.update(key, changes as UpdateSpec<TItem>)),
        updateMany: async (owner, changes) => {
            const collection = ofOwner(scopeOf("updateMany", owner));
            return guarded(() => collection.modify(changes as UpdateSpec<TItem>));
        },
        delete: (key) => guarded(() => table.delete(key)),
        clear: async (owner) => {
            const scope = scopeOf("clear", owner);
            await guarded<unknown>(() =>
                scope === null ? table.clear() : ofOwner(scope).delete(),
            );
        },
        count: async (owner) => ofOwner(scopeOf("count", owner)).count(),
        raw: table,
        db,
    };
}
