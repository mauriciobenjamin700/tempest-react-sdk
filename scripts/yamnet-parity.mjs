#!/usr/bin/env node
// @ts-check

/**
 * Numeric parity of `/speech`'s YAMNet classifier (the tf2onnx export, run by
 * `createSoundClassifier` on onnxruntime-web WASM) against Google's reference
 * YAMNet from TF Hub (TensorFlow, Python), on the same 16 kHz mono PCM (#824).
 *
 * Three steps. The PCM is written here, so both sides read the very same
 * float32 samples; the reference runs in a throwaway venv, never in the repo:
 *
 *     M=/tmp/yamnet && mkdir -p $M && for f in yamnet.onnx yamnet_class_map.csv; do \
 *       curl -sfL -o $M/$f https://huggingface.co/rostrumstudios/yamnet/resolve/main/$f; done
 *     for f in speech_whistling2.wav miaow_16k.wav; do \
 *       curl -sfL -o $M/$f https://storage.googleapis.com/audioset/$f; done
 *
 *     npm run build
 *     node scripts/yamnet-parity.mjs inputs $M /tmp/yamnet-pcm
 *
 *     uv venv /tmp/yamnet-venv && uv pip install --python /tmp/yamnet-venv/bin/python \
 *       tensorflow tensorflow-hub numpy "setuptools<81"
 *     /tmp/yamnet-venv/bin/python -I - /tmp/yamnet-pcm <<'EOF'
 *     import glob, json, os, sys
 *     import numpy as np, tensorflow_hub as hub
 *     model = hub.load("https://tfhub.dev/google/yamnet/1")
 *     out = {}
 *     for path in sorted(glob.glob(os.path.join(sys.argv[1], "*.f32"))):
 *         pcm = np.fromfile(path, dtype="<f4")
 *         scores, _, _ = model(pcm)
 *         out[os.path.basename(path)[:-4]] = scores.numpy().tolist()
 *     json.dump(out, open(os.path.join(sys.argv[1], "reference.json"), "w"))
 *     EOF
 *
 *     node scripts/yamnet-parity.mjs compare $M /tmp/yamnet-pcm
 *     node scripts/yamnet-parity.mjs fixture $M /tmp/yamnet-pcm src/speech/__fixtures__/yamnet-reference.json
 *
 * `compare` prints, per input, the frame count of each side, the max absolute
 * score error over every frame and class, top-1 agreement and the top-5
 * overlap. `fixture` writes the compact reference the opt-in test
 * `test/yamnet-parity.test.ts` pins the error against.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import * as ort from "onnxruntime-web";

import { createAudioModel, createSoundClassifier, parseClassMap } from "../dist/speech.js";

import { parityInputs } from "./yamnet-parity-inputs.mjs";

/**
 * Indices of the `k` highest scores, highest first.
 *
 * @param {ArrayLike<number>} scores
 * @param {number} k
 * @returns {number[]}
 */
function topIndices(scores, k) {
    return Array.from(scores, (score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score)
        .slice(0, k)
        .map((entry) => entry.index);
}

/**
 * Run the SDK classifier over every input.
 *
 * @param {string} modelDir
 * @returns {Promise<Record<string, Float32Array[]>>}
 */
async function sdkScores(modelDir) {
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(readFileSync(join(modelDir, "yamnet.onnx")));
    const labels = parseClassMap(readFileSync(join(modelDir, "yamnet_class_map.csv"), "utf8"));
    const classifier = createSoundClassifier(
        createAudioModel(ort, session, { feature: "waveform" }),
        labels,
    );
    /** @type {Record<string, Float32Array[]>} */
    const out = {};
    for (const [name, pcm] of Object.entries(parityInputs(modelDir))) {
        out[name] = (await classifier.classify(pcm)).frames.map((frame) => frame.scores);
    }
    await classifier.release();
    return out;
}

const [command, modelDir, pcmDir, fixturePath] = process.argv.slice(2);
if (!command || !modelDir || !pcmDir) {
    console.error("usage: yamnet-parity.mjs inputs|compare|fixture <modelDir> <pcmDir> [fixture]");
    process.exit(1);
}

if (command === "inputs") {
    for (const [name, pcm] of Object.entries(parityInputs(modelDir))) {
        writeFileSync(join(pcmDir, `${name}.f32`), new Uint8Array(pcm.buffer));
    }
    console.log(readdirSync(pcmDir).join("\n"));
} else {
    /** @type {Record<string, number[][]>} */
    const reference = JSON.parse(readFileSync(join(pcmDir, "reference.json"), "utf8"));
    const sdk = await sdkScores(modelDir);
    /** @type {Record<string, { frames: number, top5: number[][], top5Scores: number[][], fullFrame: number, full: number[] }>} */
    const fixture = {};
    let worst = 0;
    console.log(
        "| input | frames TF | frames SDK | max abs error | at frame, class (TF score) | top-1 agree | top-5 overlap |",
    );
    console.log("| --- | ---: | ---: | ---: | --- | ---: | ---: |");
    for (const [name, refFrames] of Object.entries(reference)) {
        const ours = sdk[name] ?? [];
        let maxError = 0;
        let worstFrame = 0;
        let worstClass = 0;
        let top1 = 0;
        let overlap = 0;
        const count = Math.min(refFrames.length, ours.length);
        for (let f = 0; f < count; f += 1) {
            const ref = refFrames[f] ?? [];
            const got = ours[f] ?? new Float32Array();
            for (let c = 0; c < ref.length; c += 1) {
                const error = Math.abs((ref[c] ?? 0) - (got[c] ?? 0));
                if (error > maxError) {
                    maxError = error;
                    worstFrame = f;
                    worstClass = c;
                }
            }
            const refTop = topIndices(ref, 5);
            const gotTop = topIndices(got, 5);
            if (refTop[0] === gotTop[0]) top1 += 1;
            overlap += refTop.filter((index) => gotTop.includes(index)).length;
        }
        worst = Math.max(worst, maxError);
        console.log(
            `| ${name} | ${refFrames.length} | ${ours.length} | ${maxError.toExponential(2)} | ${worstFrame}, ${worstClass} (${(refFrames[worstFrame]?.[worstClass] ?? 0).toFixed(4)}) | ${top1}/${count} | ${overlap}/${count * 5} |`,
        );
        fixture[name] = {
            frames: refFrames.length,
            top5: refFrames.map((ref) => topIndices(ref, 5)),
            top5Scores: refFrames.map((ref) =>
                topIndices(ref, 5).map((index) => Number((ref[index] ?? 0).toFixed(7))),
            ),
            fullFrame: worstFrame,
            full: (refFrames[worstFrame] ?? []).map((score) => Number(score.toFixed(7))),
        };
    }
    console.log(`\nworst max abs error: ${worst.toExponential(3)}`);
    if (command === "fixture" && fixturePath) {
        writeFileSync(fixturePath, `${JSON.stringify(fixture)}\n`);
        console.log(`wrote ${fixturePath}`);
    }
}
