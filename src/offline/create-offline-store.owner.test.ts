import { afterEach, describe, expect, it } from "vitest";
import { ALL_OWNERS, createOfflineStore, type OfflineStore } from "./create-offline-store";

interface Photo {
    id: string;
    owner_id: string;
    visit_id: string;
}

const stores: { db: { delete: () => Promise<void> } }[] = [];

afterEach(async () => {
    for (const store of stores) await store.db.delete();
    stores.length = 0;
});

/**
 * One shared tablet: Ana and Carlos each took two photos of `visit-1` and one
 * of `visit-2`.
 *
 * @param ownerField - Whether the store scopes by `owner_id`.
 * @returns The filled store.
 */
async function tabletStore(ownerField: boolean = true): Promise<OfflineStore<Photo, string>> {
    const store = createOfflineStore<Photo, string>({
        databaseName: `owner-${Math.random().toString(36).slice(2)}`,
        version: 1,
        tableName: "photos",
        indexes: "&id, owner_id, visit_id",
        ...(ownerField ? { ownerField: "owner_id" as const } : {}),
    });
    stores.push(store);
    const photos: Photo[] = [];
    for (const owner of ["ana", "carlos"]) {
        photos.push(
            { id: `${owner}-1a`, owner_id: owner, visit_id: "visit-1" },
            { id: `${owner}-1b`, owner_id: owner, visit_id: "visit-1" },
            { id: `${owner}-2a`, owner_id: owner, visit_id: "visit-2" },
        );
    }
    await store.bulkPut(photos);
    return store;
}

const signedOut: (string | undefined)[] = [undefined, ""];

describe("OfflineStore — a missing owner never reaches every owner (#780)", () => {
    const scoped: [
        string,
        (store: OfflineStore<Photo, string>, owner?: string) => Promise<unknown>,
    ][] = [
        ["list", (store, owner) => store.list(owner)],
        ["listBy", (store, owner) => store.listBy("visit_id", "visit-1", owner)],
        ["count", (store, owner) => store.count(owner)],
        ["countBy", (store, owner) => store.countBy("visit_id", "visit-1", owner)],
        ["clear", (store, owner) => store.clear(owner)],
        ["clearBy", (store, owner) => store.clearBy("visit_id", "visit-1", owner)],
        ["updateMany", (store, owner) => store.updateMany(owner, { visit_id: "moved" })],
    ];

    for (const owner of signedOut) {
        it.each(scoped)(
            `%s(${JSON.stringify(owner)}) rejects with TypeError and touches nothing`,
            async (_name, call) => {
                const store = await tabletStore();

                await expect(call(store, owner)).rejects.toThrow(TypeError);

                expect(await store.count("ana")).toBe(3);
                expect(await store.count("carlos")).toBe(3);
                expect(await store.countBy("visit_id", "visit-1", ALL_OWNERS)).toBe(4);
            },
        );
    }

    it("names the method, the owner field and the way out in the error", async () => {
        const store = await tabletStore();

        await expect(store.clear(undefined)).rejects.toThrow(
            /OfflineStore\.clear: .*"owner_id".*ALL_OWNERS/,
        );
    });

    it("refuses null cast in from untyped code", async () => {
        const store = await tabletStore();

        await expect(store.list(null as unknown as string)).rejects.toThrow(TypeError);
    });

    it("reaches every owner only when ALL_OWNERS is written out", async () => {
        const store = await tabletStore();

        expect(await store.list(ALL_OWNERS)).toHaveLength(6);
        expect(await store.count(ALL_OWNERS)).toBe(6);
        expect(await store.updateMany(ALL_OWNERS, { visit_id: "archived" })).toBe(6);
        await store.clear(ALL_OWNERS);
        expect(await store.count(ALL_OWNERS)).toBe(0);
    });

    it("leaves a store without ownerField global, whatever the owner argument", async () => {
        const store = await tabletStore(false);

        expect(await store.list()).toHaveLength(6);
        expect(await store.count("")).toBe(6);
        expect(await store.count(ALL_OWNERS)).toBe(6);
        expect(await store.countBy("visit_id", "visit-1")).toBe(4);
        expect(await store.clearBy("visit_id", "visit-2")).toBe(2);
        expect(await store.count()).toBe(4);
    });

    it("keeps put without an owner writing the record's own owner field", async () => {
        const store = await tabletStore();

        await store.put({ id: "ana-3", owner_id: "ana", visit_id: "visit-3" });

        expect(await store.count("ana")).toBe(4);
    });
});

describe("OfflineStore.countBy / clearBy — by an index, scoped to the owner (#781)", () => {
    it("counts only the owner's records for the value, even when another owner shares it", async () => {
        const store = await tabletStore();

        expect(await store.countBy("visit_id", "visit-1", "ana")).toBe(2);
        expect(await store.countBy("visit_id", "visit-1", ALL_OWNERS)).toBe(4);
        expect(await store.countBy("visit_id", "visit-9", "ana")).toBe(0);
    });

    it("deletes only the owner's records for the value and returns how many", async () => {
        const store = await tabletStore();

        expect(await store.clearBy("visit_id", "visit-1", "ana")).toBe(2);

        expect((await store.list("ana")).map((photo) => photo.id)).toEqual(["ana-2a"]);
        expect(await store.countBy("visit_id", "visit-1", "carlos")).toBe(2);
    });

    it("deletes every owner's records for the value under ALL_OWNERS", async () => {
        const store = await tabletStore();

        expect(await store.clearBy("visit_id", "visit-1", ALL_OWNERS)).toBe(4);

        expect(await store.count(ALL_OWNERS)).toBe(2);
    });

    it("rejects an index the table does not declare instead of scanning", async () => {
        const store = await tabletStore();

        await expect(store.countBy("id" as "visit_id", "x", "ana")).resolves.toBe(0);
        await expect(store.countBy("missing" as "visit_id", "visit-1", "ana")).rejects.toThrow(
            /indexed/i,
        );
        await expect(store.clearBy("missing" as "visit_id", "visit-1", "ana")).rejects.toThrow(
            /indexed/i,
        );
    });
});
