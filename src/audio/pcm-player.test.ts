import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPcmPlayer, DEFAULT_PCM_START_DELAY_MS, PCM_PLAYER_SAMPLE_RATE } from "./pcm-player";

/** `AudioBuffer` that keeps the samples written to it. */
class FakePcmBuffer {
    readonly data: Float32Array;

    constructor(
        readonly numberOfChannels: number,
        readonly length: number,
        readonly sampleRate: number,
    ) {
        this.data = new Float32Array(length);
    }

    get duration(): number {
        return this.length / this.sampleRate;
    }

    getChannelData(): Float32Array {
        return this.data;
    }
}

/** `AudioBufferSourceNode` that records when it was started and can be finished. */
class FakeBufferSource {
    buffer: FakePcmBuffer | null = null;
    startedAt: number | null = null;
    stopped = false;
    disconnected = false;
    connectedTo: unknown = null;
    onended: (() => void) | null = null;

    connect(node: unknown): void {
        this.connectedTo = node;
    }

    start(when: number): void {
        this.startedAt = when;
    }

    stop(): void {
        this.stopped = true;
    }

    disconnect(): void {
        this.disconnected = true;
    }

    /** Play out, as the browser does at the end of the buffer. */
    finish(): void {
        this.onended?.();
    }
}

/** `AudioContext` whose clock the test moves. */
class FakePlaybackContext {
    static instances: FakePlaybackContext[] = [];

    currentTime = 0;
    state: AudioContextState = "running";
    closed = false;
    resumed = 0;
    destination = { id: "speakers" };
    sources: FakeBufferSource[] = [];

    constructor() {
        FakePlaybackContext.instances.push(this);
    }

    createBuffer(channels: number, length: number, sampleRate: number): FakePcmBuffer {
        return new FakePcmBuffer(channels, length, sampleRate);
    }

    createBufferSource(): FakeBufferSource {
        const source = new FakeBufferSource();
        this.sources.push(source);
        return source;
    }

    async resume(): Promise<void> {
        this.resumed += 1;
        this.state = "running";
    }

    async close(): Promise<void> {
        this.closed = true;
    }
}

/**
 * Bytes of 16-bit little-endian PCM.
 *
 * @param samples - Integer sample values.
 * @returns The encoded bytes.
 */
function pcm(...samples: number[]): Uint8Array {
    const bytes = new Uint8Array(samples.length * 2);
    const view = new DataView(bytes.buffer);
    samples.forEach((sample, index) => view.setInt16(index * 2, sample, true));
    return bytes;
}

/** The context the player built. */
function context(): FakePlaybackContext {
    return FakePlaybackContext.instances[0];
}

let previous: unknown;
beforeEach(() => {
    FakePlaybackContext.instances = [];
    previous = (globalThis as { AudioContext?: unknown }).AudioContext;
    (globalThis as { AudioContext?: unknown }).AudioContext = FakePlaybackContext;
});
afterEach(() => {
    (globalThis as { AudioContext?: unknown }).AudioContext = previous;
});

describe("createPcmPlayer — decoding", () => {
    it("turns 16-bit little-endian samples into floats in [-1, 1)", () => {
        const player = createPcmPlayer();
        player.push(pcm(0, 16384, -32768, 32767));

        const data = context().sources[0].buffer!.data;
        expect(Array.from(data)).toEqual([0, 0.5, -1, 32767 / 32768]);
    });

    it("builds buffers at the incoming rate, leaving resampling to Web Audio", () => {
        const player = createPcmPlayer();
        player.push(pcm(1, 2));

        expect(context().sources[0].buffer!.sampleRate).toBe(PCM_PLAYER_SAMPLE_RATE);
        expect(player.sampleRate).toBe(24000);
    });

    it("joins an odd trailing byte to the next piece instead of losing a sample", () => {
        const player = createPcmPlayer();
        const bytes = pcm(100, 200, 300);
        player.push(bytes.subarray(0, 3));
        player.push(bytes.subarray(3));

        const [first, second] = context().sources;
        expect(Array.from(first.buffer!.data)).toEqual([100 / 32768]);
        expect(Array.from(second.buffer!.data)).toEqual([200 / 32768, 300 / 32768]);
    });

    it("schedules nothing for a piece shorter than one sample", () => {
        const player = createPcmPlayer();
        player.push(new Uint8Array([7]));

        expect(FakePlaybackContext.instances).toHaveLength(0);
        expect(player.playing).toBe(false);
    });

    it("accepts an ArrayBuffer and an Int16Array as well as bytes", () => {
        const player = createPcmPlayer();
        player.push(pcm(8192).buffer as ArrayBuffer);
        player.push(new Int16Array([-16384]));

        const [first, second] = context().sources;
        expect(first.buffer!.data[0]).toBe(0.25);
        expect(second.buffer!.data[0]).toBe(-0.5);
    });
});

describe("createPcmPlayer — scheduling", () => {
    it("holds the first piece back by the jitter buffer", () => {
        const player = createPcmPlayer();
        player.push(pcm(1, 2));

        expect(context().sources[0].startedAt).toBeCloseTo(DEFAULT_PCM_START_DELAY_MS / 1000);
    });

    it("starts each piece exactly where the previous one ends", () => {
        const player = createPcmPlayer({ startDelayMs: 0 });
        player.push(pcm(...new Array(2400).fill(1)));
        player.push(pcm(...new Array(1200).fill(1)));
        player.push(pcm(...new Array(600).fill(1)));

        const starts = context().sources.map((source) => source.startedAt);
        expect(starts[0]).toBe(0);
        expect(starts[1]).toBeCloseTo(0.1);
        expect(starts[2]).toBeCloseTo(0.15);
        expect(player.bufferedSeconds).toBeCloseTo(0.175);
    });

    it("restarts shortly after now when a piece arrives after the queue ran dry", () => {
        const player = createPcmPlayer({ startDelayMs: 0 });
        player.push(pcm(...new Array(2400).fill(1)));
        context().currentTime = 5;
        player.push(pcm(1, 1));

        const late = context().sources[1].startedAt!;
        expect(late).toBeGreaterThan(5);
        expect(late).toBeLessThan(5.1);
    });

    it("connects to an injected destination and never closes an injected context", async () => {
        const shared = new FakePlaybackContext();
        const destination = { id: "bus" } as unknown as AudioNode;
        const player = createPcmPlayer({
            context: shared as unknown as AudioContext,
            destination,
        });
        player.push(pcm(1));
        await player.close();

        expect(shared.sources[0].connectedTo).toBe(destination);
        expect(shared.closed).toBe(false);
    });

    it("reports onStart once per stream and playing while audio is queued", () => {
        const onStart = vi.fn();
        const player = createPcmPlayer({ onStart });
        player.push(pcm(1));
        player.push(pcm(2));

        expect(onStart).toHaveBeenCalledTimes(1);
        expect(player.playing).toBe(true);
    });

    it("hands a scheduling failure to onError and keeps the player usable", () => {
        const onError = vi.fn();
        const player = createPcmPlayer({ onError });
        player.push(pcm(1));
        context().createBuffer = (): never => {
            throw new Error("buffer refused");
        };
        player.push(pcm(2));

        expect(onError).toHaveBeenCalledWith(
            expect.objectContaining({ message: "buffer refused" }),
        );
        expect(player.playing).toBe(true);
    });
});

describe("createPcmPlayer — end, stop and close", () => {
    it("fires onEnded when the last piece of an ended stream finishes", () => {
        const onEnded = vi.fn();
        const player = createPcmPlayer({ onEnded });
        player.push(pcm(1));
        player.push(pcm(2));
        player.end();

        context().sources[0].finish();
        expect(onEnded).not.toHaveBeenCalled();
        context().sources[1].finish();
        expect(onEnded).toHaveBeenCalledTimes(1);
        expect(player.playing).toBe(false);
    });

    it("does not end a stream just because the queue ran dry before end()", () => {
        const onEnded = vi.fn();
        const player = createPcmPlayer({ onEnded });
        player.push(pcm(1));
        context().sources[0].finish();

        expect(onEnded).not.toHaveBeenCalled();
        player.end();
        expect(onEnded).toHaveBeenCalledTimes(1);
    });

    it("starts a new stream with a push after end()", () => {
        const onStart = vi.fn();
        const player = createPcmPlayer({ onStart });
        player.push(pcm(1));
        player.end();
        context().sources[0].finish();
        player.push(pcm(2));

        expect(onStart).toHaveBeenCalledTimes(2);
    });

    it("silences everything at once on stop, without onEnded", () => {
        const onEnded = vi.fn();
        const player = createPcmPlayer({ onEnded });
        player.push(pcm(1));
        player.push(pcm(2));
        player.stop();

        expect(context().sources.every((source) => source.stopped && source.disconnected)).toBe(
            true,
        );
        expect(onEnded).not.toHaveBeenCalled();
        expect(player.playing).toBe(false);
        expect(player.bufferedSeconds).toBe(0);
    });

    it("closes the context it built", async () => {
        const player = createPcmPlayer();
        player.push(pcm(1));
        await player.close();

        expect(context().closed).toBe(true);
    });

    it("resumes a suspended context on unlock, building it if needed", async () => {
        const player = createPcmPlayer();
        await player.unlock();
        expect(FakePlaybackContext.instances).toHaveLength(1);

        context().state = "suspended";
        await player.resume();
        expect(context().resumed).toBe(1);
    });

    it("swallows a refused resume of a suspended context while pushing", async () => {
        const player = createPcmPlayer();
        player.push(pcm(1));
        context().state = "suspended";
        context().resume = (): Promise<void> => Promise.reject(new Error("not allowed"));
        player.push(pcm(2));
        await Promise.resolve();

        expect(context().sources).toHaveLength(2);
    });

    it("reports Web Audio missing through onError", () => {
        (globalThis as { AudioContext?: unknown }).AudioContext = undefined;
        const onError = vi.fn();
        createPcmPlayer({ onError }).push(pcm(1));

        expect(onError).toHaveBeenCalledTimes(1);
    });
});
