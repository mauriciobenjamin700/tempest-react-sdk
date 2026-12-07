import { useQuery, type QueryClient, type UseQueryResult } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createTempestAuth } from "../auth";
import type { TempestAuth } from "../auth";
import { QueryProvider } from "../query/QueryProvider";
import { createQueryClient } from "../query/create-query-client";
import { createOfflineDatabase } from "./create-offline-database";
import { ALL_OWNERS, createOfflineStore, type OfflineStore } from "./create-offline-store";

interface Visit {
    id: string;
    technician_id: string;
    farm_name: string;
}

interface Technician {
    id: string;
}

type Auth = TempestAuth<Technician, { email: string; password: string }>;

const databases: { delete: () => Promise<void> }[] = [];

beforeEach(() => {
    localStorage.clear();
});

afterEach(async () => {
    for (const db of databases) await db.delete();
    databases.length = 0;
});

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
 * The shared tablet of the field-app recipe: the auth preset over a backend
 * that signs in whichever technician `account` names, and the recipe's
 * `visits` table with `ownerField: "technician_id"`.
 *
 * @param onSessionEnd - The recipe's teardown hook, if any.
 * @returns The auth, the store and the account switch.
 */
function tablet(onSessionEnd?: () => void): {
    auth: Auth;
    visits: OfflineStore<Visit, string>;
    signIn: (account: string) => Promise<void>;
} {
    let account = "ana";
    const fetcher = (async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path === "/api/auth/login") return jsonResponse({ access_token: `${account}-tok` });
        if (path === "/api/auth/me") return jsonResponse({ id: account });
        return new Response(null, { status: 204 });
    }) as typeof fetch;
    const auth: Auth = createTempestAuth<Technician>({
        baseURL: "https://api.test",
        prefix: "/api",
        mePath: "/auth/me",
        fetcher,
        onSessionEnd,
    });
    const database = createOfflineDatabase<{ visits: Visit }>({
        databaseName: `get-owner-${Math.random().toString(36).slice(2)}`,
        version: 1,
        tables: { visits: { indexes: "&id, technician_id", ownerField: "technician_id" } },
    });
    databases.push(database.db);
    return {
        auth,
        visits: database.store<Visit>("visits"),
        signIn: async (next) => {
            account = next;
            await auth.login({ email: `${next}@coop`, password: "x" });
        },
    };
}

/**
 * Render a hook under a `QueryProvider` bound to `client`.
 *
 * @param hook - The hook.
 * @param client - The query client.
 * @returns The rendered hook.
 */
function renderWith<T>(hook: () => T, client: QueryClient) {
    return renderHook(hook, {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryProvider client={client}>{children}</QueryProvider>
        ),
    });
}

/**
 * Issue #896, measured with the recipe's own code before touching it: Ana
 * saves a visit, opens it, signs out; Carlos signs in on the same tablet and
 * opens `/visitas/<id of Ana's visit>` (browser history, back button).
 *
 * | Path | What Carlos saw (0.101.0 recipe) |
 * | --- | --- |
 * | the query cache (`["visits", "one", id]`, logout without `clear()`) | Ana's visit, fresh (`isStale: false`, no refetch) |
 * | a fresh client (`visits.get(id)`) | Ana's visit |
 * | `visits.list("carlos")` | `[]` — the list was never the leak |
 *
 * The recipe now clears the client in `onSessionEnd`, keys the query by the
 * technician and reads with `visits.get(id, technicianId)`.
 */
describe("field-app recipe on a shared tablet (#896)", () => {
    it("the 0.101.0 recipe showed Ana's visit to Carlos, from the cache and from a fresh get", async () => {
        const { auth, visits, signIn } = tablet();
        const client = createQueryClient();
        const useVisit = (visitId: string): UseQueryResult<Visit | null, Error> =>
            useQuery({
                queryKey: ["visits", "one", visitId],
                networkMode: "always",
                queryFn: async () => (await visits.get(visitId)) ?? null,
            });

        await signIn("ana");
        await visits.put({ id: "v-ana", technician_id: "ana", farm_name: "Boa Vista" }, "ana");
        const ana = renderWith(() => useVisit("v-ana"), client);
        await waitFor(() => expect(ana.result.current.data?.farm_name).toBe("Boa Vista"));
        ana.unmount();
        await auth.logout();
        await signIn("carlos");

        const cached = renderWith(() => useVisit("v-ana"), client);
        expect(cached.result.current.data?.technician_id).toBe("ana");
        expect(cached.result.current.isStale).toBe(false);

        const fresh = renderWith(() => useVisit("v-ana"), createQueryClient());
        await waitFor(() => expect(fresh.result.current.isPending).toBe(false));
        expect(fresh.result.current.data?.technician_id).toBe("ana");
        expect(await visits.list("carlos")).toEqual([]);
    });

    it("the fixed recipe shows Carlos nothing of Ana's, from either path", async () => {
        const client = createQueryClient();
        const { auth, visits, signIn } = tablet(() => client.clear());
        const useVisit = (visitId: string): UseQueryResult<Visit | null, Error> => {
            const technicianId: string | null = auth.useAuthStore(
                (state) => state.user?.id ?? null,
            );
            return useQuery({
                queryKey: ["visits", "one", technicianId, visitId],
                enabled: technicianId !== null,
                networkMode: "always",
                queryFn: async () => (await visits.get(visitId, technicianId)) ?? null,
            });
        };

        await signIn("ana");
        await visits.put({ id: "v-ana", technician_id: "ana", farm_name: "Boa Vista" }, "ana");
        const ana = renderWith(() => useVisit("v-ana"), client);
        await waitFor(() => expect(ana.result.current.data?.farm_name).toBe("Boa Vista"));
        ana.unmount();
        await auth.logout();

        expect(client.getQueryCache().getAll()).toHaveLength(0);

        await signIn("carlos");
        const carlos = renderWith(() => useVisit("v-ana"), client);
        await waitFor(() => expect(carlos.result.current.isPending).toBe(false));
        expect(carlos.result.current.data).toBeNull();
        expect(await visits.get("v-ana", "ana")).toMatchObject({ farm_name: "Boa Vista" });
    });
});

describe("OfflineStore.get with an owner", () => {
    /**
     * A store with one visit per technician.
     *
     * @param ownerField - Whether the store scopes by `technician_id`.
     * @returns The filled store.
     */
    async function store(ownerField: boolean = true): Promise<OfflineStore<Visit, string>> {
        const visits = createOfflineStore<Visit, string>({
            databaseName: `get-owner-${Math.random().toString(36).slice(2)}`,
            version: 1,
            tableName: "visits",
            indexes: "&id, technician_id",
            ...(ownerField ? { ownerField: "technician_id" as const } : {}),
        });
        databases.push(visits.db);
        await visits.bulkPut([
            { id: "v-ana", technician_id: "ana", farm_name: "Boa Vista" },
            { id: "v-carlos", technician_id: "carlos", farm_name: "Santa Fé" },
        ]);
        return visits;
    }

    it("returns the record of that owner", async () => {
        const visits = await store();

        await expect(visits.get("v-ana", "ana")).resolves.toMatchObject({ farm_name: "Boa Vista" });
    });

    it("resolves undefined for another owner's record, as if it were not on the device", async () => {
        const visits = await store();

        await expect(visits.get("v-ana", "carlos")).resolves.toBeUndefined();
    });

    it.each([undefined, null, ""])(
        "rejects a missing owner (%j) with TypeError instead of reading by key alone",
        async (owner) => {
            const visits = await store();

            await expect(visits.get("v-ana", owner)).rejects.toThrow(
                /OfflineStore\.get: .*"technician_id".*ALL_OWNERS/,
            );
        },
    );

    it("reads by key alone with ALL_OWNERS or with no second argument", async () => {
        const visits = await store();

        await expect(visits.get("v-ana", ALL_OWNERS)).resolves.toMatchObject({ id: "v-ana" });
        await expect(visits.get("v-ana")).resolves.toMatchObject({ id: "v-ana" });
    });

    it("ignores the owner on a store without ownerField", async () => {
        const visits = await store(false);

        await expect(visits.get("v-ana", "carlos")).resolves.toMatchObject({ id: "v-ana" });
        await expect(visits.get("v-ana", undefined)).resolves.toMatchObject({ id: "v-ana" });
    });

    it("resolves undefined for a key that is not there", async () => {
        const visits = await store();

        await expect(visits.get("missing", "ana")).resolves.toBeUndefined();
    });
});
