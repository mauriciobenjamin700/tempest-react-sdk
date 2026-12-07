// @ts-check

/**
 * The inputs of the YAMNet parity check (#824), shared by
 * `scripts/yamnet-parity.mjs` (which writes them for the TensorFlow side and
 * runs the SDK on them) and `test/yamnet-parity.test.ts` (which pins the
 * error). One generator, so the PCM the reference scored is the PCM the test
 * classifies.
 */

import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const RATE = 16_000;
export const CLIPS = ["speech_whistling2.wav", "miaow_16k.wav"];

/**
 * A seeded uniform generator (mulberry32), so the noise input is the same on
 * every run and needs no file in the repo.
 *
 * @param {number} seed
 * @returns {() => number} Values in [0, 1).
 */
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Decode a 16-bit PCM mono WAV as `int16 / 32768`, which is exactly what
 * `soundfile`/`scipy` give in Python, so both sides see identical samples.
 *
 * @param {Uint8Array} bytes
 * @returns {Float32Array}
 */
function decodeWav16(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
        const id = String.fromCharCode(...bytes.subarray(offset, offset + 4));
        const size = view.getUint32(offset + 4, true);
        if (id === "fmt ") {
            const channels = view.getUint16(offset + 10, true);
            const rate = view.getUint32(offset + 12, true);
            const bits = view.getUint16(offset + 22, true);
            if (channels !== 1 || rate !== RATE || bits !== 16) {
                throw new Error(
                    `expected 16-bit mono ${RATE} Hz, got ${bits}-bit ${channels} ch ${rate} Hz`,
                );
            }
        } else if (id === "data") {
            const out = new Float32Array(size / 2);
            for (let i = 0; i < out.length; i += 1) {
                out[i] = view.getInt16(offset + 8 + i * 2, true) / 32768;
            }
            return out;
        }
        offset += 8 + size + (size % 2);
    }
    throw new Error("no data chunk");
}

/**
 * Every parity input, by name. Synthetic ones are generated here; the clips
 * come from `modelDir` (YAMNet's own tutorial audio).
 *
 * @param {string} modelDir
 * @returns {Record<string, Float32Array>}
 */
export function parityInputs(modelDir) {
    const random = mulberry32(824);
    const fixture = readFileSync(join(ROOT, "src/audio/__fixtures__/log-mel-input.f32"));
    /** @type {Record<string, Float32Array>} */
    const inputs = {
        "tone-1khz": Float32Array.from(
            { length: 3 * RATE },
            (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / RATE),
        ),
        silence: new Float32Array(2 * RATE),
        "noise-uniform": Float32Array.from({ length: 3 * RATE }, () => 0.2 * (random() * 2 - 1)),
        "log-mel-input": new Float32Array(
            fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength),
        ),
        "short-0.5s": Float32Array.from(
            { length: RATE / 2 },
            (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / RATE),
        ),
    };
    for (const clip of CLIPS) {
        inputs[basename(clip, ".wav")] = decodeWav16(readFileSync(join(modelDir, clip)));
    }
    return inputs;
}
