import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createTempestAuth } from "../auth";
import type { TempestAuth } from "../auth";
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

const created: Auth[] = [];

/**
 * Sign A in on a handle, end A the documented way — `logout()`, then
 * `clear({ resetClient: true })` — and sign B in on a new handle, with the
 * client also reset at B's login, so nothing of A is left in the client when
 * B's session starts.
 *
 * @returns The client, the database and B's handle.
 */
async function bSignedInOnAResetClient(): Promise<{
    queryClient: QueryClient;
    dbName: string;
    flushB: () => Promise<void>;
}> {
    const { fetcher, backend } = accountBackend();
    const auth = createTempestAuth<User>({
        baseURL: "https://api.example.test",
        mePath: "/api/auth/me",
        fetcher,
    });
    created.push(auth);
    const queryClient = new QueryClient();
    const dbName = `qc-signed-in-${Math.random().toString(36).slice(2)}`;
    const handleA = persistQueryClientOffline({ queryClient, databaseName: dbName, auth });
    await auth.login({ email: "a", password: "x" });
    await auth.logout();
    await handleA.clear({ resetClient: true });
    backend.account = "B";
    await auth.login({ email: "b", password: "x" });
    queryClient.clear();
    const handleB = persistQueryClientOffline({ queryClient, databaseName: dbName, auth });
    return {
        queryClient,
        dbName,
        flushB: async () => {
            await handleB.flush();
            handleB.unsubscribe();
        },
    };
}

/**
 * Security audit run-17 hardening (#684), pinned as a boundary: data of A that
 * enters the client **after** B's session started is persisted as B's, and no
 * reset of the in-memory `QueryClient` — not at A's logout, not at B's login —
 * changes that, because the reset runs before the data arrives.
 *
 * The data does not come through the SDK: a promise of the app started in A's
 * session that resolves late and calls `setQueryData`, or a `queryFn` that
 * reads a store of the app holding A's data. Inside the client both are
 * indistinguishable from B's own write and B's own fetch, and the browser has
 * no async context to tell which session started them. The SDK's boundary is
 * its request layer (`auth.api` refuses a response of an ended session, #609)
 * and the writes made while nobody is signed in (#653); the app guards its own
 * promises with `auth.sessionKey()` captured where they start, as
 * `docs/query.md` shows. If this ever becomes distinguishable, invert these
 * assertions and say how.
 */
describe("persistQueryClientOffline — data of A entering the client during B's session (#684)", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    afterEach(() => {
        for (const auth of created.splice(0)) auth.dispose();
    });

    it("persists as B's an app write that lands after B's login, even with the client reset at both ends", async () => {
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient();
        queryClient.setQueryData(["a-late"], ["private-of-A"]);
        await flushB();

        expect(await persistedData(dbName)).toEqual({ "a-late": ["private-of-A"] });
    });

    it("persists as B's what a queryFn reads from an app store still holding A's data", async () => {
        const appStore = { orders: ["private-of-A"] };
        const { queryClient, dbName, flushB } = await bSignedInOnAResetClient();
        await queryClient.fetchQuery({
            queryKey: ["orders"],
            queryFn: () => Promise.resolve(appStore.orders),
        });
        await flushB();

        expect(await persistedData(dbName)).toEqual({ orders: ["private-of-A"] });
    });
});
