/**
 * Numeric parity of `/speech`'s YAMNet classifier with Google's reference
 * YAMNet (TF Hub, TensorFlow 2.22 on CPU), on the same 16 kHz PCM (#824).
 *
 * The reference scores live in `src/speech/__fixtures__/yamnet-reference.json`
 * (per frame: TF's top-5 classes and scores; per input: the full 521-score
 * vector of the frame where the two sides diverge most). They were produced
 * by `scripts/yamnet-parity.mjs`, whose header has every command, Python side
 * included. Measured on 06/12/2026 (Node 24.15, onnxruntime-web WASM, one
 * thread, `node scripts/yamnet-parity.mjs compare $M <pcm dir>`):
 *
 * | input | frames TF / SDK | max abs error | top-1 | top-5 overlap |
 * | --- | ---: | ---: | ---: | ---: |
 * | `log-mel-input` (repo fixture, 2 s) | 4 / 4 | 2.95e-6 | 4/4 | 20/20 |
 * | `miaow_16k` (6.7 s) | 13 / 13 | 3.96e-6 | 13/13 | 65/65 |
 * | `noise-uniform` (3 s) | 6 / 6 | 1.49e-6 | 6/6 | 30/30 |
 * | `short-0.5s` | 1 / 1 | 6.97e-6 | 1/1 | 5/5 |
 * | `silence` (2 s) | 4 / 4 | 3.06e-9 | 4/4 | 12/20 |
 * | `speech_whistling2` (4.9 s) | 10 / 10 | 4.44e-6 | 10/10 | 50/50 |
 * | `tone-1khz` (3 s) | 6 / 6 | 6.69e-4 | 6/6 | 30/30 |
 *
 * The tone is the outlier, and not from preprocessing: the waveform enters
 * the graph untouched and the log-mel is computed inside it. A pure tone
 * leaves 11% of its log-mel bins at the `log(mel + 0.001)` floor, where a
 * float32 STFT rounding of 2.7e-5 in linear mel becomes 2.4e-3 in log
 * (compared on the graphs' own log-mel outputs); the classifier carries that
 * to 6.7e-4 in one score. Silence's top-5 overlap is ties among scores of
 * ~1e-9, not a ranking difference. Bounds are the measurement with margin.
 *
 * Opt-in, like `src/speech/sound-classifier.yamnet.test.ts`: the model and the
 * two clips (YAMNet's own tutorial audio) stay out of the repo.
 *
 *     M=/tmp/yamnet && mkdir -p $M && for f in yamnet.onnx yamnet_class_map.csv; do \
 *       curl -sfL -o $M/$f https://huggingface.co/rostrumstudios/yamnet/resolve/main/$f; done
 *     for f in speech_whistling2.wav miaow_16k.wav; do \
 *       curl -sfL -o $M/$f https://storage.googleapis.com/audioset/$f; done
 *     YAMNET_MODEL_DIR=$M npx vitest run test/yamnet-parity.test.ts
 *
 * @vitest-environment node
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import * as ort from "onnxruntime-web";
import { describe, expect, it } from "vitest";

import { createAudioModel } from "@/speech/audio-model";
import { createSoundClassifier, parseClassMap, YAMNET_HOP_MS } from "@/speech/sound-classifier";

import { parityInputs } from "../scripts/yamnet-parity-inputs.mjs";
import reference from "../src/speech/__fixtures__/yamnet-reference.json";

const DIR = process.env.YAMNET_MODEL_DIR;

/** Pinned max abs score error per input: the measurement above, with margin. */
const BOUND: Record<string, number> = {
    "log-mel-input": 2e-5,
    miaow_16k: 2e-5,
    "noise-uniform": 2e-5,
    "short-0.5s": 2e-5,
    silence: 2e-5,
    speech_whistling2: 2e-5,
    "tone-1khz": 1e-3,
};

interface ReferenceInput {
    frames: number;
    top5: number[][];
    top5Scores: number[][];
    fullFrame: number;
    full: number[];
}

/**
 * Index of the highest score.
 *
 * @param scores The scores.
 * @returns The index.
 */
function argmax(scores: Float32Array): number {
    let best = 0;
    for (let i = 1; i < scores.length; i += 1) {
        if ((scores[i] as number) > (scores[best] as number)) best = i;
    }
    return best;
}

describe.skipIf(!DIR)("YAMNet parity with TF Hub", () => {
    it("scores every input within the pinned error, frame for frame", async () => {
        ort.env.wasm.numThreads = 1;
        const session = await ort.InferenceSession.create(
            readFileSync(join(DIR as string, "yamnet.onnx")),
        );
        const labels = parseClassMap(
            readFileSync(join(DIR as string, "yamnet_class_map.csv"), "utf8"),
        );
        const classifier = createSoundClassifier(
            createAudioModel(ort, session, { feature: "waveform" }),
            labels,
        );
        const inputs = parityInputs(DIR as string);
        const expected = reference as Record<string, ReferenceInput>;
        expect(Object.keys(inputs).sort()).toEqual(Object.keys(expected).sort());

        for (const [name, pcm] of Object.entries(inputs)) {
            const ref = expected[name] as ReferenceInput;
            const bound = BOUND[name] as number;
            const { frames } = await classifier.classify(pcm);
            expect(frames, name).toHaveLength(ref.frames);
            frames.forEach((frame, f) => {
                expect(frame.startMs).toBe(f * YAMNET_HOP_MS);
                const top5 = ref.top5[f] as number[];
                expect(argmax(frame.scores), `${name} #${f}`).toBe(top5[0]);
                top5.forEach((index, rank) => {
                    const error = Math.abs(
                        (frame.scores[index] as number) - (ref.top5Scores[f]?.[rank] as number),
                    );
                    expect(error, `${name} #${f} class ${index}`).toBeLessThanOrEqual(bound);
                });
            });
            const worst = (frames[ref.fullFrame] as { scores: Float32Array }).scores;
            const maxError = ref.full.reduce(
                (max, score, index) => Math.max(max, Math.abs(score - (worst[index] as number))),
                0,
            );
            expect(maxError, name).toBeLessThanOrEqual(bound);
        }
        await classifier.release();
    }, 120_000);
});
