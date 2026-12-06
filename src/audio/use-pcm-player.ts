import { useCallback, useEffect, useRef, useState } from "react";
import { useLatestRef } from "../hooks/use-latest-ref";
import { createPcmPlayer, type PcmPlayer, type PcmPlayerOptions } from "./pcm-player";

/** What {@link usePcmPlayer} returns. Every function is stable. */
export interface UsePcmPlayerResult {
    /** Queue a piece of 16-bit little-endian mono PCM. See {@link PcmPlayer.push}. */
    push: (chunk: ArrayBuffer | Uint8Array | Int16Array) => void;
    /** No more pieces will come. */
    end: () => void;
    /** Silence now and drop everything queued. */
    stop: () => void;
    /** Resume audio inside a user gesture. See {@link PcmPlayer.unlock}. */
    unlock: () => Promise<void>;
    /** Whether audio is scheduled or sounding. */
    playing: boolean;
}

/**
 * Keep one {@link PcmPlayer} for the component's lifetime, built on first use.
 *
 * Nothing is created until the first `push` or `unlock`, so a screen that may
 * never speak opens no `AudioContext` — browsers cap how many can be alive at
 * once. The player is closed on unmount, which also stops whatever is still
 * sounding.
 *
 * `sampleRate`, `context`, `destination` and `startDelayMs` are read when the
 * player is built; `onStart`, `onEnded` and `onError` are read at call time, so
 * passing a new callback on every render is fine.
 *
 * @param options - See {@link PcmPlayerOptions}.
 * @returns Stable functions and the `playing` state.
 *
 * @example
 * const voice = usePcmPlayer();
 *
 * async function send(text: string) {
 *   await voice.unlock();
 *   api.sendMessage(text, { speak: true });
 * }
 *
 * type VoiceEvent = { type: "audio_chunk"; pcm: string } | { type: "audio_end" };
 *
 * useEventStream<VoiceEvent>("/api/stream", {
 *   onMessage: ({ data }) => {
 *     if (data.type === "audio_chunk") voice.push(base64ToBytes(data.pcm));
 *     if (data.type === "audio_end") voice.end();
 *   },
 * });
 */
export function usePcmPlayer(options: PcmPlayerOptions = {}): UsePcmPlayerResult {
    const [playing, setPlaying] = useState(false);
    const optionsRef = useLatestRef(options);
    const playerRef = useRef<PcmPlayer | null>(null);

    const player = useCallback((): PcmPlayer => {
        if (playerRef.current) return playerRef.current;
        const initial = optionsRef.current;
        playerRef.current = createPcmPlayer({
            sampleRate: initial.sampleRate,
            context: initial.context,
            destination: initial.destination,
            startDelayMs: initial.startDelayMs,
            onStart: () => {
                setPlaying(true);
                optionsRef.current.onStart?.();
            },
            onEnded: () => {
                setPlaying(false);
                optionsRef.current.onEnded?.();
            },
            onError: (error) => optionsRef.current.onError?.(error),
        });
        return playerRef.current;
    }, [optionsRef]);

    useEffect(() => {
        return () => {
            const current = playerRef.current;
            playerRef.current = null;
            if (current) void current.close().catch(() => undefined);
        };
    }, []);

    const push = useCallback(
        (chunk: ArrayBuffer | Uint8Array | Int16Array): void => player().push(chunk),
        [player],
    );
    const end = useCallback((): void => playerRef.current?.end(), []);
    const stop = useCallback((): void => {
        playerRef.current?.stop();
        setPlaying(false);
    }, []);
    const unlock = useCallback((): Promise<void> => player().unlock(), [player]);

    return { push, end, stop, unlock, playing };
}
