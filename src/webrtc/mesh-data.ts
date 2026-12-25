/** What travels over a data channel. */
export type MeshData = string | ArrayBuffer | ArrayBufferView<ArrayBuffer>;

/**
 * Receives what a peer sent with {@link PeerMesh.sendData} or
 * {@link PeerMesh.broadcast}.
 *
 * @param peerId - The peer the message came from.
 * @param data - The payload: a string, or an `ArrayBuffer` for binary.
 */
export type MeshDataListener = (peerId: string, data: MeshData) => void;

/**
 * Options of `openDataChannel`: the browser's own `RTCDataChannelInit`, under the
 * name `tempest-react-native-sdk` gives it, so shared code imports one type.
 */
export type WebRtcDataChannelInit = RTCDataChannelInit;

/**
 * Label of the channel the offering side opens inside `addPeer`, which carries
 * `sendData`, `broadcast` and `onData`.
 *
 * Opening it before the first offer puts the SCTP section in that offer, so
 * either side can open more channels later without renegotiating. The label is
 * the one `tempest-react-native-sdk` uses, so a web and a native mesh share the
 * channel. A peer that is not a Tempest mesh receives it in its
 * `ondatachannel` and can ignore it by this label.
 */
export const BOOTSTRAP_DATA_CHANNEL_LABEL = "__tempest_bootstrap__";

/**
 * How many messages wait for one peer's shared channel to open.
 *
 * Past this, `sendData` refuses: a remote peer that never opens the channel
 * would otherwise grow the queue without bound.
 */
export const MESH_DATA_QUEUE_LIMIT = 256;

/** The shared channel to one peer, what waits for it, and every channel to close. */
interface MeshDataLane {
    channel: RTCDataChannel | null;
    pending: MeshData[];
    channels: Set<RTCDataChannel>;
}

/** The data side of a mesh, one lane per peer. */
export interface MeshDataLanes {
    /** Start tracking a peer, before its shared channel exists. */
    open: (peerId: string) => void;
    /**
     * Make `channel` the peer's shared channel: send what was queued once it
     * opens and hand its messages to the listeners while `isLive()` holds. A
     * channel that already closed is ignored.
     */
    adopt: (peerId: string, channel: RTCDataChannel, isLive: () => boolean) => void;
    /**
     * Remember an app channel until it closes, so dropping the peer closes it
     * too.
     */
    track: (peerId: string, channel: RTCDataChannel) => void;
    /**
     * Send now when the shared channel is open, queue while it is connecting.
     *
     * @returns `false` when there is no lane, the channel closed, the queue is
     *   full or the browser refused the message.
     */
    send: (peerId: string, data: MeshData) => boolean;
    /** Close every channel of one peer and forget its queue. */
    drop: (peerId: string) => void;
    /** Close every channel of every peer. */
    clear: () => void;
    /** Subscribe to shared-channel messages; returns the unsubscribe. */
    subscribe: (listener: MeshDataListener) => () => void;
}

/**
 * Hand one message to the browser.
 *
 * `send` throws on a message over the peer's size limit, on a full send buffer
 * and on a channel that closed since the check. Each is a refusal, not a crash.
 *
 * @param channel - An open channel.
 * @param data - The payload.
 * @returns Whether the browser took it.
 */
function trySend(channel: RTCDataChannel, data: MeshData): boolean {
    try {
        if (typeof data === "string") channel.send(data);
        else if (data instanceof ArrayBuffer) channel.send(data);
        else channel.send(data);
        return true;
    } catch {
        return false;
    }
}

/**
 * Copy a binary payload before it waits in the queue.
 *
 * An open channel copies the bytes when `send` is called; a queued message would
 * otherwise go out with whatever the caller wrote to the buffer in the meantime.
 *
 * @param data - The payload.
 * @returns A payload nobody else holds. Strings are returned as they are.
 */
function snapshot(data: MeshData): MeshData {
    if (typeof data === "string") return data;
    if (data instanceof ArrayBuffer) return data.slice(0);
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
}

/**
 * Build the lanes a mesh keeps for its data channels.
 *
 * @param onDropped - Called when a queued message is refused once the channel
 *   opens. `sendData` had already answered `true` for it.
 * @returns The lanes.
 */
export function createMeshDataLanes(onDropped: () => void): MeshDataLanes {
    const lanes = new Map<string, MeshDataLane>();
    const listeners = new Set<MeshDataListener>();

    const flush = (channel: RTCDataChannel, lane: MeshDataLane): void => {
        for (const data of lane.pending.splice(0)) if (!trySend(channel, data)) onDropped();
    };

    const drop = (peerId: string): void => {
        const lane = lanes.get(peerId);
        if (lane === undefined) return;
        lanes.delete(peerId);
        for (const channel of [...lane.channels]) channel.close();
    };

    /**
     * Keep a channel in the lane while it is open or opening, so dropping the
     * peer closes it, and let it go the moment it closes.
     *
     * A remote peer can open and close channels on its own link for as long as
     * the link lives; without the release, every closed one stayed reachable
     * until `removePeer` or `stop`.
     *
     * @param lane - The peer's lane.
     * @param channel - The channel to hold.
     * @returns Whether the channel was held: `false` when it had already closed.
     */
    const hold = (lane: MeshDataLane, channel: RTCDataChannel): boolean => {
        if (channel.readyState === "closed") return false;
        lane.channels.add(channel);
        channel.addEventListener("close", () => lane.channels.delete(channel), { once: true });
        return true;
    };

    return {
        open: (peerId) => {
            lanes.set(peerId, { channel: null, pending: [], channels: new Set() });
        },
        adopt: (peerId, channel, isLive) => {
            const lane = lanes.get(peerId);
            if (lane === undefined || !hold(lane, channel)) return;
            lane.channel = channel;
            channel.binaryType = "arraybuffer";
            channel.addEventListener("open", () => {
                if (isLive()) flush(channel, lane);
            });
            channel.addEventListener("message", (event: MessageEvent<MeshData>) => {
                if (!isLive()) return;
                for (const listener of [...listeners]) listener(peerId, event.data);
            });
            if (channel.readyState === "open") flush(channel, lane);
        },
        track: (peerId, channel) => {
            channel.binaryType = "arraybuffer";
            const lane = lanes.get(peerId);
            if (lane !== undefined) hold(lane, channel);
        },
        send: (peerId, data) => {
            const lane = lanes.get(peerId);
            if (lane === undefined) return false;
            const { channel, pending } = lane;
            if (channel?.readyState === "open") {
                flush(channel, lane);
                return trySend(channel, data);
            }
            const connecting = channel === null || channel.readyState === "connecting";
            if (!connecting || pending.length >= MESH_DATA_QUEUE_LIMIT) return false;
            pending.push(snapshot(data));
            return true;
        },
        drop,
        clear: () => {
            for (const peerId of [...lanes.keys()]) drop(peerId);
        },
        subscribe: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
