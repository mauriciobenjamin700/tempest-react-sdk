import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { bindSessionIdentity } from "../auth/session-identity";
import { createOfflineStore } from "../offline/create-offline-store";
import { persistQueryClientOffline, type OfflineQuerySession } from "./offline-persistence";

interface PersistedRow {
    id: string;
    state?: { queries: { queryKey: unknown[]; state: { data: unknown } }[] };
}

/** A session source the test drives, with the preset's notifications counted. */
interface FakeSession {
    /** What `persistQueryClientOffline` receives as `auth`. */
    auth: OfflineQuerySession;
    /** Install `key` (or nobody with `null`) and notify every listener. */
    install: (key: string | null) => void;
    /** How many listeners are subscribed to the source right now. */
    listeners: () => number;
}

/**
 * A session shaped like `createTempestAuth`'s: its `sessionKey` is bound to a
 * session identity whose `subscribe` the test can count.
 *
 * @returns The session, its switch and its listener count.
 */
function fakeSession(): FakeSession {
    let key: string | null = null;
    const subscribed = new Set<() => void>();
    const sessionKey = (): string | null => key;
    bindSessionIdentity(sessionKey, {
        current: sessionKey,
        subscribe: (listener: () => void): (() => void) => {
            const entry = (): void => listener();
            subscribed.add(entry);
            return () => {
                subscribed.delete(entry);
            };
        },
    });
    return {
        auth: { sessionKey, isSessionKnown: () => true },
        install: (next: string | null) => {
            key = next;
            for (const listener of [...subscribed]) listener();
        },
        listeners: () => subscribed.size,
    };
}

/**
 * A fresh IndexedDB name per test.
 *
 * @returns The name.
 */
function databaseName(): string {
    return `qc-watcher-${Math.random().toString(36).slice(2)}`;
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
 * Security audit run-17 hardening (#684): the client-wide watcher of signed-out
 * writes (#653) kept the session source of the first handle created on a
 * `QueryClient` for the client's whole life, and never removed the listener it
 * added to that source.
 *
 * Measured on `2ccd095`: a handle on another session source created later on
 * the same client was not watched by its own source, so a write landing after
 * its account logged out was stamped with the next account; every client that
 * ever had a handle kept one listener on the preset forever, one per
 * create/dispose cycle.
 */
describe("persistQueryClientOffline — the signed-out write watcher follows the live handles (#684)", () => {
    it("watches a later handle by its own session source, not the first handle's", async () => {
        const queryClient = new QueryClient();
        const dbName = databaseName();
        const first = fakeSession();
        const second = fakeSession();
        persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: first.auth,
        }).unsubscribe();

        const handleB = persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: second.auth,
        });
        second.install("B");
        queryClient.setQueryData(["b-orders"], ["private-of-B"]);
        await handleB.flush();
        second.install(null);
        await handleB.clear({ resetClient: true });
        queryClient.setQueryData(["b-late"], ["private-of-B"]);

        second.install("C");
        const handleC = persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: second.auth,
        });
        queryClient.setQueryData(["c-draft"], ["draft-of-C"]);
        await handleC.flush();
        handleC.unsubscribe();

        expect(await persistedData(dbName)).toEqual({ "c-draft": ["draft-of-C"] });
    });

    it("sees a session installed and ended between two cache events by a later handle's source", async () => {
        const queryClient = new QueryClient();
        const dbName = databaseName();
        const first = fakeSession();
        const second = fakeSession();
        persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: first.auth,
        }).unsubscribe();
        const handleB = persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: second.auth,
        });

        second.install("B");
        second.install(null);
        await handleB.clear({ resetClient: true });
        queryClient.setQueryData(["b-late"], ["private-of-B"]);

        second.install("C");
        const handleC = persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            auth: second.auth,
        });
        queryClient.setQueryData(["c-draft"], ["draft-of-C"]);
        await handleC.flush();
        handleC.unsubscribe();

        expect(await persistedData(dbName)).toEqual({ "c-draft": ["draft-of-C"] });
    });

    it("counts a write as signed in only when every live handle's session says so", async () => {
        const queryClient = new QueryClient();
        const dbName = databaseName();
        const second = fakeSession();
        const handleA = persistQueryClientOffline({
            queryClient,
            databaseName: dbName,
            getPrincipal: () => "A",
        });
        const handleB = persistQueryClientOffline({
            queryClient,
            databaseName: "other-" + dbName,
            auth: second.auth,
        });
        queryClient.setQueryData(["written-while-b-signed-out"], ["unknown"]);
        await handleA.flush();
        handleA.unsubscribe();
        handleB.unsubscribe();

        expect(await persistedData(dbName)).toEqual({});
    });

    it("removes its listener from the session source once every handle on the client is disposed", () => {
        const queryClient = new QueryClient();
        const session = fakeSession();
        const one = persistQueryClientOffline({
            queryClient,
            databaseName: databaseName(),
            auth: session.auth,
        });
        const two = persistQueryClientOffline({
            queryClient,
            databaseName: databaseName(),
            auth: session.auth,
        });
        expect(session.listeners()).toBeGreaterThan(0);

        one.unsubscribe();
        void two.clear();

        expect(session.listeners()).toBe(0);
    });

    it("leaves no listener on the session source across many create/dispose cycles", async () => {
        const session = fakeSession();
        for (let cycle = 0; cycle < 25; cycle += 1) {
            const queryClient = new QueryClient();
            const handle = persistQueryClientOffline({
                queryClient,
                databaseName: databaseName(),
                auth: session.auth,
            });
            queryClient.setQueryData(["cycle"], [cycle]);
            if (cycle % 2 === 0) handle.unsubscribe();
            else await handle.clear({ resetClient: true });
        }

        expect(session.listeners()).toBe(0);
    });

    it("drops its listener as soon as a session was seen, since nothing it notes can change after that", () => {
        const queryClient = new QueryClient();
        const session = fakeSession();
        const handle = persistQueryClientOffline({
            queryClient,
            databaseName: databaseName(),
            auth: session.auth,
        });
        const withHandleAndWatcher = session.listeners();

        session.install("A");

        expect(session.listeners()).toBe(withHandleAndWatcher - 1);
        handle.unsubscribe();
        expect(session.listeners()).toBe(0);
    });
});
