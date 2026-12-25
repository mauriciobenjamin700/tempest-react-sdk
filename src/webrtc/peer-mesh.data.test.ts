import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    FakeDataChannel,
    FakePeerConnection,
    installPeerConnection,
} from "../../test/webrtc-mocks";
import { BOOTSTRAP_DATA_CHANNEL_LABEL, MESH_DATA_QUEUE_LIMIT } from "./mesh-data";
import type { MeshData } from "./mesh-data";
import type { MeshMessage, PeerMeshOptions } from "./mesh-types";
import { createPeerMesh, type PeerMesh } from "./peer-mesh";

/** Build a mesh with one audio slot. */
function meshWith(overrides: Partial<PeerMeshOptions> = {}): PeerMesh {
    return createPeerMesh({
        slots: [{ name: "mic", kind: "audio" }],
        send: () => undefined,
        ...overrides,
    });
}

/** The connection opened for the nth peer. */
function connection(index = 0): FakePeerConnection {
    return FakePeerConnection.instances[index];
}

/**
 * Two meshes signalling to each other, as `ana` (offers) and `bia` (answers).
 *
 * @param ana - Options of the offering side.
 * @param bia - Options of the answering side.
 * @returns Both meshes, both connections, and `openShared` to finish the channel
 *   the way the browser does: deliver the far end, then open both.
 */
async function pair(ana: Partial<PeerMeshOptions> = {}, bia: Partial<PeerMeshOptions> = {}) {
    const meshes: Record<string, PeerMesh> = {};
    const relay =
        (from: string) =>
        (message: MeshMessage): void =>
            void meshes[message.to].accept({ ...message, from });
    meshes.ana = meshWith({ ...ana, send: relay("ana") });
    meshes.bia = meshWith({ ...bia, send: relay("bia") });
    await meshes.ana.addPeer("bia", { offerer: true });
    await vi.waitFor(() => expect(connection(0).remoteDescription).not.toBeNull());
    const [near, far] = FakePeerConnection.instances;
    const openShared = (): void => {
        const end = new FakeDataChannel(BOOTSTRAP_DATA_CHANNEL_LABEL);
        far.emitDataChannel(end);
        FakeDataChannel.join(near.channels[0], end);
    };
    return { ana: meshes.ana, bia: meshes.bia, near, far, openShared };
}

let restore: () => void;
beforeEach(() => {
    restore = installPeerConnection();
});
afterEach(() => restore());

describe("createPeerMesh — messages over the shared channel", () => {
    it("exchanges messages between two peers, both ways", async () => {
        const { ana, bia, openShared } = await pair();
        const atAna = vi.fn();
        const atBia = vi.fn();
        ana.onData(atAna);
        bia.onData(atBia);
        openShared();

        expect(ana.sendData("bia", "oi")).toBe(true);
        expect(bia.sendData("ana", "olá")).toBe(true);

        expect(atBia.mock.calls).toEqual([["ana", "oi"]]);
        expect(atAna.mock.calls).toEqual([["bia", "olá"]]);
    });

    it("opens the shared channel before the first offer, on the offering side only", async () => {
        const { near, far } = await pair();
        expect(near.channels.map((channel) => channel.label)).toEqual([
            BOOTSTRAP_DATA_CHANNEL_LABEL,
        ]);
        expect(far.channels).toEqual([]);

        const order: string[] = [];
        const create = FakePeerConnection.prototype.createDataChannel;
        const offer = FakePeerConnection.prototype.createOffer;
        vi.spyOn(FakePeerConnection.prototype, "createDataChannel").mockImplementation(function (
            this: FakePeerConnection,
            label,
        ) {
            order.push("channel");
            return create.call(this, label);
        });
        vi.spyOn(FakePeerConnection.prototype, "createOffer").mockImplementation(function (
            this: FakePeerConnection,
        ) {
            order.push("offer");
            return offer.call(this);
        });
        await meshWith().addPeer("p", { offerer: true });
        vi.restoreAllMocks();
        expect(order).toEqual(["channel", "offer"]);
    });

    it("queues what is sent before the channel opens, on both sides, in order", async () => {
        const { ana, bia, openShared } = await pair();
        const atAna = vi.fn();
        const atBia = vi.fn();
        ana.onData(atAna);
        bia.onData(atBia);

        expect([ana.sendData("bia", "1"), ana.sendData("bia", "2")]).toEqual([true, true]);
        expect(bia.sendData("ana", "3")).toBe(true);
        expect(atBia).not.toHaveBeenCalled();

        openShared();
        expect(atBia.mock.calls.map(([, data]) => data)).toEqual(["1", "2"]);
        expect(atAna.mock.calls.map(([, data]) => data)).toEqual(["3"]);
    });

    it("adopts a channel that arrives already open", async () => {
        const { bia, far } = await pair();
        bia.sendData("ana", "early");
        const end = new FakeDataChannel(BOOTSTRAP_DATA_CHANNEL_LABEL);
        end.readyState = "open";
        far.emitDataChannel(end);
        expect(end.sent).toEqual(["early"]);
    });

    it("refuses once the queue is full instead of growing without bound", async () => {
        const mesh = meshWith();
        await mesh.addPeer("p", { offerer: true });
        for (let i = 0; i < MESH_DATA_QUEUE_LIMIT; i += 1) {
            expect(mesh.sendData("p", String(i))).toBe(true);
        }
        expect(mesh.sendData("p", "one too many")).toBe(false);

        connection().channels[0].setState("open");
        expect(connection().channels[0].sent).toHaveLength(MESH_DATA_QUEUE_LIMIT);
        expect(mesh.sendData("p", "room again")).toBe(true);
    });

    it("refuses an unknown peer, a closed channel and a stopped mesh", async () => {
        const { ana, near, openShared } = await pair();
        expect(ana.sendData("nobody", "x")).toBe(false);
        openShared();
        near.channels[0].close();
        expect(ana.sendData("bia", "x")).toBe(false);
        ana.stop();
        expect(ana.sendData("bia", "x")).toBe(false);
        expect(ana.broadcast("x")).toBe(0);
    });

    it("answers false for a message the browser refuses", async () => {
        const { ana, near, openShared } = await pair();
        openShared();
        expect(ana.sendData("bia", "x".repeat(near.channels[0].maxMessageSize + 1))).toBe(false);
        expect(ana.sendData("bia", "small")).toBe(true);
    });

    it("reports a queued message the browser refuses, and still sends the rest", async () => {
        const onNotice = vi.fn();
        const mesh = meshWith({ onNotice });
        await mesh.addPeer("p", { offerer: true });
        const [channel] = connection().channels;
        mesh.sendData("p", "x".repeat(channel.maxMessageSize + 1));
        mesh.sendData("p", "small");
        channel.setState("open");
        expect(channel.sent).toEqual(["small"]);
        expect(onNotice.mock.calls).toEqual([["data_send_failed"]]);
    });

    it("delivers binary as an ArrayBuffer, with the bytes it had when it was sent", async () => {
        const { ana, bia, near, openShared } = await pair();
        const seen: MeshData[] = [];
        bia.onData((_, data) => seen.push(data));
        const whole = new Uint8Array([1, 2, 3, 4]);
        ana.sendData("bia", whole.subarray(1, 3));
        ana.sendData("bia", whole.buffer);
        whole.fill(9);
        openShared();
        ana.sendData("bia", new Uint8Array([7]));
        ana.sendData("bia", new Uint8Array([8]).buffer);

        expect(near.channels[0].binaryType).toBe("arraybuffer");
        expect(seen.map((data) => [...new Uint8Array(data as ArrayBuffer)])).toEqual([
            [2, 3],
            [1, 2, 3, 4],
            [7],
            [8],
        ]);
    });

    it("broadcasts to every peer and counts who it reached", async () => {
        const mesh = meshWith();
        await mesh.addPeer("a", { offerer: true });
        await mesh.addPeer("b", { offerer: true });
        await mesh.addPeer("c", { offerer: true });
        connection(0).channels[0].setState("open");
        connection(2).channels[0].close();
        expect(mesh.broadcast("hi")).toBe(2);
        connection(1).channels[0].setState("open");
        expect(connection(0).channels[0].sent).toEqual(["hi"]);
        expect(connection(1).channels[0].sent).toEqual(["hi"]);
    });

    it("stops delivering after the unsubscribe, and to a removed peer's channel", async () => {
        const { bia, far } = await pair();
        const first = vi.fn();
        const second = vi.fn();
        const unsubscribe = bia.onData(first);
        bia.onData(second);
        const end = new FakeDataChannel(BOOTSTRAP_DATA_CHANNEL_LABEL);
        far.emitDataChannel(end);
        end.receive("1");
        unsubscribe();
        end.receive("2");
        bia.removePeer("ana");
        end.receive("3");
        expect(first.mock.calls).toEqual([["ana", "1"]]);
        expect(second.mock.calls.map(([, data]) => data)).toEqual(["1", "2"]);
    });

    it("drops the queue with the peer: a new link starts empty", async () => {
        const mesh = meshWith();
        await mesh.addPeer("p", { offerer: true });
        mesh.sendData("p", "old");
        mesh.removePeer("p");
        await mesh.addPeer("p", { offerer: true });
        connection(0).channels[0].setState("open");
        connection(1).channels[0].setState("open");
        expect(connection(0).channels[0].sent).toEqual([]);
        expect(connection(1).channels[0].sent).toEqual([]);
    });
});

describe("createPeerMesh — the app's own channels", () => {
    it("opens one on an existing link, from either side, with its options", async () => {
        const { ana, bia, near, far } = await pair();
        const cursor = ana.openDataChannel("bia", "cursor", { ordered: false });
        const chat = bia.openDataChannel("ana", "chat");
        expect(cursor).toBe(near.channels[1]);
        expect(near.channels[1]).toMatchObject({ label: "cursor", init: { ordered: false } });
        expect(chat).toBe(far.channels[0]);
        expect(ana.openDataChannel("nobody", "chat")).toBeNull();
        ana.stop();
        expect(ana.openDataChannel("bia", "chat")).toBeNull();
    });

    it("announces the peer's channel and forwards its messages with the label", async () => {
        const onDataChannel = vi.fn();
        const onDataMessage = vi.fn();
        const { ana, bia, near, far, openShared } = await pair(
            {},
            { onDataChannel, onDataMessage },
        );
        const onData = vi.fn();
        bia.onData(onData);
        openShared();
        ana.openDataChannel("bia", "chat");
        const end = new FakeDataChannel("chat");
        far.emitDataChannel(end);
        FakeDataChannel.join(near.channels[1], end);
        near.channels[1].send("hello");

        expect(onDataChannel.mock.calls).toEqual([["ana", end]]);
        expect(onDataMessage.mock.calls).toEqual([["ana", "chat", "hello"]]);
        expect(onData).not.toHaveBeenCalled();
    });

    it("forwards messages on a channel opened here too", async () => {
        const onDataMessage = vi.fn();
        const { ana, near } = await pair({ onDataMessage });
        ana.openDataChannel("bia", "chat");
        near.channels[1].receive("reply");
        expect(onDataMessage.mock.calls).toEqual([["bia", "chat", "reply"]]);
    });

    it("closes every channel of a link with it", async () => {
        const { ana, bia, near, far } = await pair();
        ana.openDataChannel("bia", "chat");
        const incoming = new FakeDataChannel("files");
        far.emitDataChannel(incoming);
        ana.removePeer("bia");
        bia.stop();
        expect(near.channels.map((channel) => channel.readyState)).toEqual(["closed", "closed"]);
        expect(incoming.readyState).toBe("closed");
    });

    it("lets go of a channel once it closes, so a peer cycling channels piles nothing up", async () => {
        const { bia, far } = await pair();
        const cycled = ["files", BOOTSTRAP_DATA_CHANNEL_LABEL, "late"].map((label) => {
            const channel = new FakeDataChannel(label);
            const close = vi.spyOn(channel, "close");
            if (label === "late") channel.setState("closed");
            far.emitDataChannel(channel);
            if (label !== "late") channel.setState("closed");
            return close;
        });
        const live = new FakeDataChannel("chat");
        const closeLive = vi.spyOn(live, "close");
        far.emitDataChannel(live);

        bia.removePeer("ana");

        for (const close of cycled) expect(close).not.toHaveBeenCalled();
        expect(closeLive).toHaveBeenCalledTimes(1);
    });

    it("ignores a channel and its messages once the mesh stopped", async () => {
        const onDataChannel = vi.fn();
        const onDataMessage = vi.fn();
        const { bia, far } = await pair({}, { onDataChannel, onDataMessage });
        const end = new FakeDataChannel("chat");
        far.emitDataChannel(end);
        bia.stop();
        end.receive("late");
        far.emitDataChannel(new FakeDataChannel("late"));
        expect(onDataChannel).toHaveBeenCalledTimes(1);
        expect(onDataMessage).not.toHaveBeenCalled();
    });

    it("opens no channel when a callback stops the mesh inside addPeer", async () => {
        let mesh: PeerMesh | null = null;
        mesh = meshWith({ onPeers: () => mesh?.stop() });
        await expect(mesh.addPeer("p", { offerer: true })).resolves.toBeUndefined();
        expect(connection().channels).toEqual([]);
    });
});
