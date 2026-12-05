import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";
import {
    createOfflineSync,
    type OfflineSync,
    type OfflineSyncConfig,
    type OutboxEntry,
} from "./create-offline-sync";

interface Visit {
    notes: string;
}

/**
 * One shared tablet whose sign-in is `who.current`.
 *
 * @param who - The signed-in principal, mutable by the test.
 * @param extra - Config overrides.
 * @returns The engine and its `deliver` spy.
 */
function tablet(
    who: { current: string | null },
    extra: Partial<OfflineSyncConfig<Visit, unknown>> = {},
): { sync: OfflineSync<Visit>; deliver: ReturnType<typeof vi.fn> } {
    const deliver = vi.fn(async (_entry: OutboxEntry<Visit>) => undefined);
    const sync = createOfflineSync<Visit, unknown>({
        databaseName: `pending-owner-${Math.random().toString(36).slice(2)}`,
        watermark: { get: () => null, set: () => undefined, clear: () => undefined },
        deliver,
        pullPage: async () => ({ items: [], nextCursor: null, serverTime: null }),
        applyRemote: async () => undefined,
        isOnline: () => true,
        getPrincipal: () => who.current,
        foreignEntries: "hold",
        ...extra,
    });
    return { sync, deliver };
}

describe("createOfflineSync — the pending count belongs to who is signed in (#770)", () => {
    it("shows the next technician 0 pending and 3 held after the previous one's 3 edits", async () => {
        const who = { current: "ana" as string | null };
        const { sync, deliver } = tablet(who);
        for (const id of ["v1", "v2", "v3"]) await sync.enqueue("update", id, { notes: "ana" });

        who.current = "carlos";
        await sync.flush();
        await sync.flush();

        expect(deliver).not.toHaveBeenCalled();
        expect(sync.getState()).toMatchObject({ pending: 0, held: 3, phase: "idle" });
        expect(await sync.pendingCount()).toBe(0);
        sync.dispose();
    });

    it("counts the signed-in technician's own edits as pending next to the held ones", async () => {
        const who = { current: "ana" as string | null };
        const { sync } = tablet(who, { isOnline: () => false });
        await sync.enqueue("update", "v1", { notes: "ana" });
        await sync.enqueue("update", "v2", { notes: "ana" });

        who.current = "carlos";
        await sync.enqueue("update", "v3", { notes: "carlos" });

        expect(sync.getState()).toMatchObject({ pending: 1, held: 2 });
        expect(await sync.pendingCount()).toBe(1);
        sync.dispose();
    });

    it("never lists another technician's payload in listPending", async () => {
        const who = { current: "ana" as string | null };
        const { sync } = tablet(who, { isOnline: () => false });
        await sync.enqueue("update", "v1", { notes: "ana's private note" });
        who.current = "carlos";
        await sync.enqueue("update", "v2", { notes: "carlos" });

        const listed = await sync.listPending();

        expect(listed.map((entry) => entry.payload?.notes)).toEqual(["carlos"]);
        who.current = "ana";
        expect((await sync.listPending()).map((entry) => entry.payload?.notes)).toEqual([
            "ana's private note",
        ]);
        sync.dispose();
    });

    it('under "drop", does not count the previous account\'s entries before the first flush deletes them', async () => {
        const who = { current: "ana" as string | null };
        const { sync } = tablet(who, { foreignEntries: "drop", isOnline: () => false });
        await sync.enqueue("update", "v1", { notes: "ana" });

        who.current = "carlos";
        await sync.enqueue("update", "v2", { notes: "carlos" });

        expect(sync.getState()).toMatchObject({ pending: 1, held: 1 });
        sync.dispose();
    });

    it("keeps pending as the whole queue and held at 0 without getPrincipal", async () => {
        const { sync } = tablet(
            { current: null },
            { getPrincipal: undefined, isOnline: () => false },
        );
        await sync.enqueue("update", "v1", { notes: "a" });
        await sync.enqueue("update", "v2", { notes: "b" });

        expect(sync.getState()).toMatchObject({ pending: 2, held: 0 });
        expect(await sync.pendingCount()).toBe(2);
        expect(await sync.listPending()).toHaveLength(2);
        sync.dispose();
    });

    it("leaves the badge of the next technician in sync, not pending forever", async () => {
        const who = { current: "ana" as string | null };
        const { sync } = tablet(who);
        for (const id of ["v1", "v2", "v3"]) await sync.enqueue("update", id, { notes: "ana" });
        who.current = "carlos";
        await sync.flush();

        render(createElement(SyncStatusBadge, { sync }));

        expect(screen.getByRole("status")).toHaveTextContent("Sincronizado");
        expect(screen.getByRole("status")).not.toHaveTextContent("3");
        sync.dispose();
    });
});
