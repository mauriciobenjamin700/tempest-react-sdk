import { QueryClient, isCancelledError } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createTempestAuth, withSession } from "../auth";
import type { TempestAuth } from "../auth";
import { SessionSupersededError } from "../http/errors";
import { createOfflineStore } from "../offline/create-offline-store";
import { persistQueryClientOffline } from "./offline-persistence";

interface User {
    id: string;
}

type Auth = TempestAuth<User, { email: string; password: string }>;

interface PersistedRow {
    id: string;
    state?: { queries: { queryKey: unknown[]; state: { data: unknown } }[] };
}

/**
 * Build a JSON `Response`.
 *
 * @param body - Value to serialize.
 * @returns The response.
 */
function jsonResponse(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
    });
}

/**
 * A backend that signs in whichever account `backend.account` names.
 *
 * @returns The fetcher and the account switch.
 */
function accountBackend(): { fetcher: typeof fetch; backend: { account: string } } {
    const backend = { account: "A" };
    let issued = 0;
    const fetcher = (async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path === "/api/auth/login") {
            issued += 1;
            return jsonResponse({ access_token: `${backend.account}-tok-${issued}` });
        }
        if (path === "/api/auth/me") return jsonResponse({ id: backend.account });
        return new Response(null, { status: 204 });
    }) as typeof fetch;
    return { fetcher, backend };
}

/**
 * The persisted queries as `key → data`, or `null` without a row.
 *
 * @param dbName - The database.
 * @returns Each persisted query's first key segment mapped to its data.
 */
async function persistedData(dbName: string): Promise<Record<string, unknown> | null> {
    const store = createOfflineStore<PersistedRow, string>({
        databaseName: dbName,
        version: 1,
        tableName: "cache",
        indexes: "&id",
        keyPath: "id",
    });
    const row = await store.get("tanstack-query");
    if (!row?.state) return null;
    return Object.fromEntries(
        row.state.queries.map((query) => [String(query.queryKey[0]), query.state.data]),
    );
}

/**
 * A promise the test resolves from outside — the app's own slow operation.
 *
 * @returns The promise and its resolve.
 */
function lateResult<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

const created: Auth[] = [];

/** Where {@link bSignedInOnAResetClient} lets a test hook in. */
interface SwitchHooks {
    /** Runs while A is signed in, before the logout: where work starts in A. */
    duringA?: (auth: Auth, queryClient: QueryClient) => void;
    /** The preset's `onSessionEnd`. */
    onSessionEnd?: () => void;
}

/**
 * Sign A in on a handle, end A the documented way — `logout()`, then
 * `clear({ resetClient: true })` — and sign B in on a new handle, with the
 * client also reset at B's login, so nothing of A is left in the client when
 * B's session starts.
 *
 * @param hooks - Where the test starts work in A, and the session-end hook.
 * @returns The preset, the client, the database and B's handle.
 */
async function bSignedInOnAResetClient(hooks: SwitchHooks = {}): Promise<{
    auth: Auth;
    queryClient: QueryClient;
    dbName: string;
    flushB: () => Promise<void>;
}> {
    const { fetcher, backend } = accountBackend();
    const auth = createTempestAuth<User>({
        baseURL: "https://api.example.test",
        mePath: "/api/auth/me",
        fetcher,
        onSessionEnd: hooks.onSessionEnd,
    });
    created.push(auth);
    const queryClient = new QueryClient();
    const dbName = `qc-signed-in-${Math.random().toString(36).slice(2)}`;
    const handleA = persistQueryClientOffline({ queryClient, databaseName: dbName, auth });
    await auth.login({ email: "a", password: "x" });
    hooks.duringA?.(auth, queryClient);
    await auth.logout();
    await handleA.clear({ resetClient: true });
    backend.account = "B";
    await auth.login({ email: "b", password: "x" });
    queryClient.clear();
    const handleB = persistQueryClientOffline({ queryClient, databaseName: dbName, auth });
    return {
        auth,
        queryClient,
        dbName,
        flushB: async () => {
            await handleB.flush();
            handleB.unsubscribe();
        },
    };
}

/**
 * Security audit run-17 hardening (#684), then #892: data of A that enters the
 * client **after** B's session started is persisted as B's, and no reset of
 * the in-memory `QueryClient` — not at A's logout, not at B's login — changes
 * that, because the reset runs before the data arrives.
 *
 * The data does not come through the SDK: a promise of the app started in A's
 * session that resolves late and calls `setQueryData`, or a `queryFn` that
 * reads a store of the app holding A's data. Inside the client both are
 * indistinguishable from B's own write and B's own fetch, and the browser has
 * no async context to tell which session started them.
 *
 * Until #892 the way out was a manual step in `docs/query.md` (capture
 * `auth.sessionKey()` where the promise starts, compare before writing). It is
 * now `withSession(auth, fn)`. The tests without it are kept, renamed: they
 * still show the leak the primitive exists for. A `queryFn` started in A needs
 * nothing — the reset cancelled its query before it resolved. A read of the app's
 * store that starts in B's session stays out of any primitive's reach (nothing
 * tells it apart from B's own read) and is pinned with the `onSessionEnd` clear
 * that covers it.
 */
describe("persistQueryClientOffline — data of A entering the client during B's session (#684, #892)", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    afterEach(() => {
        for (const auth of created.splice(0)) auth.dispose();
    });

    it("persists as B's an app promise started in A that writes after B's login, when it is not bound to its session", async () => {
        const late = lateResult<string[]>();
        let written: Promise<unknown> = Promise.resolve();
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient({
            duringA: (_auth, client) => {
                written = late.promise.then((data) => client.setQueryData(["a-late"], data));
            },
        });
        late.resolve(["private-of-A"]);
        await written;
        await flushB();

        expect(queryClient.getQueryData(["a-late"])).toEqual(["private-of-A"]);
        expect(await persistedData(dbName)).toEqual({ "a-late": ["private-of-A"] });
    });

    it("keeps off B's screen and snapshot the same promise bound with withSession", async () => {
        const late = lateResult<string[]>();
        let outcome: Promise<unknown> = Promise.resolve();
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient({
            duringA: (auth, client) => {
                outcome = withSession(auth, () => late.promise)().then((data) =>
                    client.setQueryData(["a-late"], data),
                );
            },
        });
        late.resolve(["private-of-A"]);
        await expect(outcome).rejects.toBeInstanceOf(SessionSupersededError);
        await flushB();

        expect(queryClient.getQueryData(["a-late"])).toBeUndefined();
        expect(await persistedData(dbName)).not.toHaveProperty("a-late");
    });

    it("needs no binding for a queryFn started in A: the reset cancelled its query before it resolved", async () => {
        const late = lateResult<string[]>();
        let fetched: Promise<unknown> = Promise.resolve();
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient({
            duringA: (_auth, client) => {
                fetched = client
                    .fetchQuery({ queryKey: ["orders"], queryFn: () => late.promise })
                    .catch((error: unknown) => error);
            },
        });
        late.resolve(["private-of-A"]);
        expect(isCancelledError(await fetched)).toBe(true);
        await flushB();

        expect(queryClient.getQueryData(["orders"])).toBeUndefined();
        expect(await persistedData(dbName)).not.toHaveProperty("orders");
    });

    it("persists as B's what a queryFn started in B reads from an app store still holding A's data, withSession or not", async () => {
        const appStore = { orders: ["private-of-A"] };
        const { auth, queryClient, dbName, flushB } = await bSignedInOnAResetClient();
        await queryClient.fetchQuery({
            queryKey: ["orders"],
            queryFn: withSession(auth, () => Promise.resolve(appStore.orders)),
        });
        await flushB();

        expect(await persistedData(dbName)).toEqual({ orders: ["private-of-A"] });
    });

    it("keeps A's data out of B's snapshot when the app clears its own store in onSessionEnd", async () => {
        const appStore = { orders: ["private-of-A"] };
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient({
            onSessionEnd: () => {
                appStore.orders = [];
            },
        });
        await queryClient.fetchQuery({
            queryKey: ["orders"],
            queryFn: () => Promise.resolve(appStore.orders),
        });
        await flushB();

        expect(await persistedData(dbName)).toEqual({ orders: [] });
    });
});
