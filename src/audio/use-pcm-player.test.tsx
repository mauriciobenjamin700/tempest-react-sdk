import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePcmPlayer } from "./use-pcm-player";

/** `AudioBufferSourceNode` stand-in that can be finished by the test. */
class HookSource {
    buffer: unknown = null;
    onended: (() => void) | null = null;
    stopped = false;

    connect(): void {}

    start(): void {}

    stop(): void {
        this.stopped = true;
    }

    disconnect(): void {}
}

/** `AudioContext` stand-in that records every context the hook opens. */
class HookContext {
    static instances: HookContext[] = [];

    currentTime = 0;
    state: AudioContextState = "suspended";
    closed = false;
    destination = {};
    sources: HookSource[] = [];

    constructor() {
        HookContext.instances.push(this);
    }

    createBuffer(): { getChannelData: () => Float32Array } {
        const data = new Float32Array(1);
        return { getChannelData: () => data };
    }

    createBufferSource(): HookSource {
        const source = new HookSource();
        this.sources.push(source);
        return source;
    }

    async resume(): Promise<void> {
        this.state = "running";
    }

    async close(): Promise<void> {
        this.closed = true;
    }
}

let previous: unknown;
beforeEach(() => {
    HookContext.instances = [];
    previous = (globalThis as { AudioContext?: unknown }).AudioContext;
    (globalThis as { AudioContext?: unknown }).AudioContext = HookContext;
});
afterEach(() => {
    (globalThis as { AudioContext?: unknown }).AudioContext = previous;
});

describe("usePcmPlayer", () => {
    it("opens no AudioContext until the first push or unlock", async () => {
        const { result } = renderHook(() => usePcmPlayer());
        expect(HookContext.instances).toHaveLength(0);

        await act(() => result.current.unlock());
        expect(HookContext.instances).toHaveLength(1);
        expect(HookContext.instances[0].state).toBe("running");
    });

    it("tracks playing from the first piece to the end of the stream", () => {
        const onEnded = vi.fn();
        const { result } = renderHook(() => usePcmPlayer({ onEnded }));

        act(() => result.current.push(new Int16Array([1])));
        expect(result.current.playing).toBe(true);

        act(() => {
            result.current.end();
            HookContext.instances[0].sources[0].onended?.();
        });
        expect(result.current.playing).toBe(false);
        expect(onEnded).toHaveBeenCalledTimes(1);
    });

    it("calls the latest callback, not the one from the first render", () => {
        const first = vi.fn();
        const second = vi.fn();
        const { result, rerender } = renderHook(({ onEnded }) => usePcmPlayer({ onEnded }), {
            initialProps: { onEnded: first },
        });
        act(() => result.current.push(new Int16Array([1])));
        rerender({ onEnded: second });

        act(() => {
            result.current.end();
            HookContext.instances[0].sources[0].onended?.();
        });
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it("keeps its functions stable across renders", () => {
        const { result, rerender } = renderHook(() => usePcmPlayer());
        const before = result.current;
        rerender();

        expect(result.current.push).toBe(before.push);
        expect(result.current.end).toBe(before.end);
        expect(result.current.stop).toBe(before.stop);
        expect(result.current.unlock).toBe(before.unlock);
    });

    it("stops the sound and leaves playing false on stop", () => {
        const { result } = renderHook(() => usePcmPlayer());
        act(() => result.current.push(new Int16Array([1])));
        act(() => result.current.stop());

        expect(HookContext.instances[0].sources[0].stopped).toBe(true);
        expect(result.current.playing).toBe(false);
    });

    it("ignores end and stop before anything was pushed", () => {
        const { result } = renderHook(() => usePcmPlayer());
        act(() => {
            result.current.end();
            result.current.stop();
        });

        expect(HookContext.instances).toHaveLength(0);
    });

    it("hands an error to the latest onError", () => {
        (globalThis as { AudioContext?: unknown }).AudioContext = undefined;
        const onError = vi.fn();
        const { result } = renderHook(() => usePcmPlayer({ onError }));
        act(() => result.current.push(new Int16Array([1])));

        expect(onError).toHaveBeenCalledTimes(1);
    });

    it("swallows a refused close on unmount", async () => {
        const { result, unmount } = renderHook(() => usePcmPlayer());
        act(() => result.current.push(new Int16Array([1])));
        HookContext.instances[0].close = (): Promise<void> => Promise.reject(new Error("gone"));
        unmount();
        await Promise.resolve();

        expect(HookContext.instances[0].sources[0].stopped).toBe(true);
    });

    it("closes the context it opened on unmount", () => {
        const { result, unmount } = renderHook(() => usePcmPlayer());
        act(() => result.current.push(new Int16Array([1])));
        unmount();

        expect(HookContext.instances[0].closed).toBe(true);
        expect(HookContext.instances[0].sources[0].stopped).toBe(true);
    });
});
