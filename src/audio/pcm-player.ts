/**
 * Gapless playback of PCM that arrives in pieces, as a streamed text-to-speech
 * response does.
 */

/** Sample rate of OpenAI's `response_format: "pcm"`, and XTTS/Bark's native one. */
export const PCM_PLAYER_SAMPLE_RATE = 24000;

/** Default jitter buffer before the first piece plays, in milliseconds. */
export const DEFAULT_PCM_START_DELAY_MS = 100;

/**
 * Lead, in seconds, given to a piece that arrives after the previous one
 * finished. Short on purpose: the listener is already hearing silence.
 */
const UNDERRUN_LEAD_SECONDS = 0.03;

/** Options for {@link createPcmPlayer}. */
export interface PcmPlayerOptions {
    /** Rate of the incoming samples, in Hz. Default {@link PCM_PLAYER_SAMPLE_RATE}. */
    sampleRate?: number;
    /**
     * Context to play in. Default: a new `AudioContext`, built on first use and
     * closed by `close()`. An injected one is never closed by the player.
     */
    context?: AudioContext;
    /** Node every piece connects to. Default: the context's `destination`. */
    destination?: AudioNode;
    /**
     * Audio held back before the first piece starts, in milliseconds. Default
     * {@link DEFAULT_PCM_START_DELAY_MS}. Absorbs network jitter between the
     * first pieces, which otherwise play with gaps.
     */
    startDelayMs?: number;
    /** Called when sound starts after the player was idle. */
    onStart?: () => void;
    /** Called once the last piece of a stream closed with `end()` finished. */
    onEnded?: () => void;
    /** Called when a piece cannot be scheduled. The stream keeps going. */
    onError?: (error: unknown) => void;
}

/** A running player. */
export interface PcmPlayer {
    /** Sample rate the pieces are read at. */
    readonly sampleRate: number;
    /** Whether a piece is scheduled or sounding. */
    readonly playing: boolean;
    /** Seconds of audio scheduled ahead of what is playing now. */
    readonly bufferedSeconds: number;
    /**
     * Queue a piece of 16-bit little-endian mono PCM. Any size is accepted: a
     * trailing odd byte is kept and joined to the next piece. A push after
     * `end()` starts a new stream.
     */
    push(chunk: ArrayBuffer | Uint8Array | Int16Array): void;
    /** No more pieces will come; `onEnded` fires when the queued audio finishes. */
    end(): void;
    /** Silence now and drop everything queued. `onEnded` does not fire. */
    stop(): void;
    /**
     * Build the context if needed and resume it. Call it inside the click that
     * starts the request (the send button): browsers only let audio start from
     * a user gesture, and pieces that arrive seconds later are no longer one.
     */
    unlock(): Promise<void>;
    /** Same as {@link PcmPlayer.unlock}. */
    resume(): Promise<void>;
    /** Stop, and close the context when the player built it. */
    close(): Promise<void>;
}

/**
 * The `AudioContext` constructor this browser offers, if any.
 *
 * @returns The constructor, or `undefined` outside a browser with Web Audio.
 */
function audioContextConstructor(): typeof AudioContext | undefined {
    if (typeof AudioContext !== "undefined") return AudioContext;
    return (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

/**
 * View any accepted piece as bytes, without copying.
 *
 * An `Int16Array` is read through its bytes, which assumes a little-endian
 * host — every browser engine is one.
 *
 * @param chunk - The piece as pushed.
 * @returns The same bytes as a `Uint8Array`.
 */
function asBytes(chunk: ArrayBuffer | Uint8Array | Int16Array): Uint8Array {
    if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
    return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
}

/**
 * Decode 16-bit little-endian PCM bytes into floats in `[-1, 1)`.
 *
 * @param bytes - An even number of bytes.
 * @returns One float per sample.
 */
function decodeInt16(bytes: Uint8Array): Float32Array {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const samples = new Float32Array(bytes.byteLength / 2);
    for (let index = 0; index < samples.length; index += 1) {
        samples[index] = view.getInt16(index * 2, true) / 32768;
    }
    return samples;
}

/**
 * Play streamed 16-bit PCM without gaps.
 *
 * Each piece becomes an `AudioBuffer` at the incoming rate and starts exactly
 * where the previous one ends, so pieces of any size join seamlessly. When the
 * context runs at another rate (48 kHz is common), Web Audio resamples each
 * buffer on playback — no resampler runs here. The first piece waits
 * `startDelayMs` so a little audio is queued before sound starts; a piece that
 * arrives after the queue ran dry starts right away with a short lead instead
 * of being scheduled in the past, which the browser would clip.
 *
 * Bytes are split on sample boundaries across pushes: an odd byte left at the
 * end of a piece is joined to the next one, because network chunks follow
 * packet sizes, not samples.
 *
 * @param options - See {@link PcmPlayerOptions}.
 * @returns The player.
 *
 * @example
 * const player = createPcmPlayer({ onEnded: () => setSpeaking(false) });
 * sendButton.onclick = async () => {
 *   await player.unlock();
 *   const response = await fetch("/api/openai/v1/audio/speech", {
 *     method: "POST",
 *     headers: { "Content-Type": "application/json" },
 *     body: JSON.stringify({ input: text, response_format: "pcm", stream_format: "audio" }),
 *   });
 *   const reader = response.body!.getReader();
 *   for (;;) {
 *     const { done, value } = await reader.read();
 *     if (done) break;
 *     player.push(value);
 *   }
 *   player.end();
 * };
 */
export function createPcmPlayer(options: PcmPlayerOptions = {}): PcmPlayer {
    const sampleRate = options.sampleRate ?? PCM_PLAYER_SAMPLE_RATE;
    const startDelaySeconds = (options.startDelayMs ?? DEFAULT_PCM_START_DELAY_MS) / 1000;
    const ownsContext = options.context === undefined;
    let context: AudioContext | null = options.context ?? null;
    let leftover: Uint8Array = new Uint8Array(0);
    let nextStartTime = 0;
    let playing = false;
    let ended = false;
    const sources = new Set<AudioBufferSourceNode>();

    /**
     * The context, built on first use.
     *
     * @returns The context.
     * @throws {Error} When this browser has no Web Audio.
     */
    function ensureContext(): AudioContext {
        if (context) return context;
        const Constructor = audioContextConstructor();
        if (!Constructor) throw new Error("Web Audio is not available in this environment");
        context = new Constructor();
        return context;
    }

    /**
     * Fire `onEnded` once the stream was closed and nothing is left sounding.
     *
     * A trailing odd byte is dropped here: half a sample has no sound.
     */
    function settleIfDone(): void {
        if (!ended || sources.size > 0) return;
        playing = false;
        ended = false;
        nextStartTime = 0;
        leftover = new Uint8Array(0);
        options.onEnded?.();
    }

    /**
     * Schedule one decoded piece right after the queued audio.
     *
     * @param audio - The context to schedule in.
     * @param samples - The piece, as floats.
     */
    function schedule(audio: AudioContext, samples: Float32Array): void {
        const buffer = audio.createBuffer(1, samples.length, sampleRate);
        buffer.getChannelData(0).set(samples);
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(options.destination ?? audio.destination);
        const earliest = audio.currentTime + UNDERRUN_LEAD_SECONDS;
        const startAt = !playing
            ? audio.currentTime + startDelaySeconds
            : Math.max(nextStartTime, earliest);
        source.onended = (): void => {
            sources.delete(source);
            source.disconnect();
            settleIfDone();
        };
        source.start(startAt);
        sources.add(source);
        nextStartTime = startAt + samples.length / sampleRate;
        if (!playing) {
            playing = true;
            options.onStart?.();
        }
    }

    /** Silence now and forget everything queued. */
    function stop(): void {
        for (const source of sources) {
            source.onended = null;
            source.stop();
            source.disconnect();
        }
        sources.clear();
        leftover = new Uint8Array(0);
        nextStartTime = 0;
        playing = false;
        ended = false;
    }

    /**
     * Build and resume the context.
     *
     * @returns Resolves once the context is running (or the browser refused).
     */
    async function unlock(): Promise<void> {
        const audio = ensureContext();
        if (audio.state === "suspended") await audio.resume();
    }

    return {
        sampleRate,
        get playing(): boolean {
            return playing;
        },
        get bufferedSeconds(): number {
            if (!playing || !context) return 0;
            return Math.max(0, nextStartTime - context.currentTime);
        },
        push(chunk: ArrayBuffer | Uint8Array | Int16Array): void {
            ended = false;
            const incoming = asBytes(chunk);
            const bytes = new Uint8Array(leftover.byteLength + incoming.byteLength);
            bytes.set(leftover, 0);
            bytes.set(incoming, leftover.byteLength);
            const even = bytes.byteLength - (bytes.byteLength % 2);
            leftover = bytes.slice(even);
            if (even === 0) return;
            try {
                const audio = ensureContext();
                if (audio.state === "suspended") void audio.resume().catch(() => undefined);
                schedule(audio, decodeInt16(bytes.subarray(0, even)));
            } catch (error) {
                options.onError?.(error);
            }
        },
        end(): void {
            ended = true;
            settleIfDone();
        },
        stop,
        unlock,
        resume: unlock,
        async close(): Promise<void> {
            stop();
            if (ownsContext && context) {
                const audio = context;
                context = null;
                await audio.close();
            }
        },
    };
}
