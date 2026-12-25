// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { build } from "esbuild";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as PipelineModule from "./preprocess/pipeline";

/**
 * How `/vision` reports its own failures (#963).
 *
 * `src/vision/` is vendored from `ort-vision-sdk-web`, which ships its tests outside
 * the `src/` that `npm run vendor:vision` copies, so these are the only guard the
 * vendored tree has here. Two properties, both invisible to the type checker:
 *
 * - `error.name` survives a minifier. Up to the 0.14.0 vendor the classes read it from
 *   `new.target.name`; bundled with `esbuild --minify`, all eight reported one letter
 *   (`ModelLoadError` → `"t"`), so telemetry grouping on the name lost the type.
 * - Every failure of a task, decoder or preprocess helper is an `OrtVisionError`, so
 *   the `catch` the `/vision` page documents matches. The 0.14.0 vendor threw a bare
 *   `Error` from 23 places in 7 files (`grep -rn "throw new Error(" src/vision`).
 *
 * ONNX Runtime is mocked, and so are the two preprocess pipelines' canvas halves.
 */

const VISION = import.meta.dirname;

/** Every class `core/exceptions.ts` declares. */
const ERROR_CLASSES = [
    "OrtVisionError",
    "ModelLoadError",
    "InferenceError",
    "ProviderNotAvailableError",
    "ImageLoadError",
    "LabelMapError",
    "NoDetectionsError",
    "FusionError",
] as const;

/**
 * Files allowed to throw a built-in `RangeError`, with the reason on the record.
 *
 * A contradictory option is a programming error rather than a vision failure, and
 * `toFeedData`'s is turned into a `ModelLoadError` by `OrtSession.create`.
 */
const RANGE_ERROR_FILES: Record<string, string> = {
    "normalization.ts": "contradictory `normalization` / `mean` / `std` options",
    "core/dtypes.ts": "`toFeedData`, which `OrtSession.create` turns into a ModelLoadError",
};

/** A stand-in for `ort.Tensor` carrying just what the SDK reads. */
class FakeTensor {
    constructor(
        public readonly type: string,
        public readonly data: Float32Array,
        public readonly dims: number[],
    ) {}
}

/** Output names the stubbed session declares. */
let outputNames: string[] = [];

/** Tensors the stubbed session answers a `run` call with. */
let cannedOutputs: Record<string, FakeTensor> = {};

vi.mock("onnxruntime-web", () => ({
    Tensor: FakeTensor,
    InferenceSession: {
        create: vi.fn(() =>
            Promise.resolve({
                inputNames: ["images"],
                outputNames,
                inputMetadata: undefined,
                outputMetadata: undefined,
                run: () => Promise.resolve(cannedOutputs),
                release: () => Promise.resolve(),
            }),
        ),
    },
}));

vi.mock("./preprocess/pipeline", async (importOriginal) => {
    const actual = await importOriginal<typeof PipelineModule>();
    class FakePipeline {
        constructor(
            private readonly w: number,
            private readonly h: number,
        ) {}
        run(): Record<string, unknown> {
            const data = new Float32Array(3 * this.w * this.h);
            return { data, scale: 1, padLeft: 0, padTop: 0, reused: false };
        }
        release(): void {}
    }
    return { ...actual, LetterboxPipeline: FakePipeline, ResizePipeline: FakePipeline };
});

const errors = await import("./core/exceptions");
const { Classifier } = await import("./tasks/classifier");
const { Detector } = await import("./tasks/detector");
const { Segmenter } = await import("./tasks/segmenter");
const { decodeYolo, decodeYoloAnchors } = await import("./postprocess/detection");
const { decodeYoloSeg } = await import("./postprocess/segmentation");
const { fromCv2, resize, toCHW } = await import("./preprocess/image");
const { RGBImage } = await import("./types");
const { LetterboxPipeline, ResizePipeline } =
    await vi.importActual<typeof PipelineModule>("./preprocess/pipeline");

type ErrorClass = new (message: string, options?: ErrorOptions) => Error;

/**
 * A blank 32x32 RGB image.
 *
 * @returns The image.
 */
function image(): InstanceType<typeof RGBImage> {
    return new RGBImage(new Uint8Array(32 * 32 * 3), 32, 32);
}

/**
 * Whatever `action` throws or rejects with.
 *
 * @param action - The call expected to fail.
 * @returns The failure, or `undefined` when the call succeeds.
 */
async function failureOf(action: () => unknown): Promise<unknown> {
    try {
        await action();
    } catch (error) {
        return error;
    }
    return undefined;
}

/**
 * Every non-test `.ts` file under `src/vision`, relative to it.
 *
 * @param directory - Directory to walk.
 * @returns Relative paths.
 */
function sourceFiles(directory: string = VISION): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")
            ? [relative(VISION, path)]
            : [];
    });
}

const anchorOptions = {
    originalWidth: 32,
    originalHeight: 32,
    padLeft: 0,
    padTop: 0,
    scale: 1,
    confThreshold: 0.25,
    iouThreshold: 0.45,
    maxDetections: 300,
};

const segOptions = { ...anchorOptions, numClasses: 1, inputWidth: 32, inputHeight: 32 };

describe("vision · exception names", () => {
    it("lists every class the module exports", () => {
        expect(Object.keys(errors).sort()).toEqual([...ERROR_CLASSES].sort());
    });

    it.each(ERROR_CLASSES)("%s carries its own name and stays an OrtVisionError", (name) => {
        const ErrorType = errors[name] as ErrorClass;
        const cause = new Error("root");
        const error = new ErrorType("message", { cause });

        expect(error.name).toBe(name);
        expect(error.message).toBe("message");
        expect(error.cause).toBe(cause);
        expect(error).toBeInstanceOf(errors.OrtVisionError);
        expect(error).toBeInstanceOf(Error);
        expect(String(error)).toBe(`${name}: message`);
    });

    it("keeps the names once esbuild has minified the classes", async () => {
        const bundle = await build({
            entryPoints: [join(VISION, "core", "exceptions.ts")],
            bundle: true,
            minify: true,
            format: "cjs",
            write: false,
        });
        const code = (bundle.outputFiles[0] as { text: string }).text;
        const module = { exports: {} as Record<string, ErrorClass> };
        new Function("module", "exports", code)(module, module.exports);
        const minified = module.exports;

        expect((minified["ModelLoadError"] as ErrorClass).name).not.toBe("ModelLoadError");
        for (const name of ERROR_CLASSES) {
            expect(new (minified[name] as ErrorClass)("message").name).toBe(name);
        }
    });
});

describe("vision · typed failures", () => {
    beforeEach(() => {
        outputNames = ["output0"];
        cannedOutputs = {};
    });

    it("throws no generic Error anywhere in src/vision", () => {
        const offenders = sourceFiles().filter((file) => {
            const source = readFileSync(join(VISION, file), "utf8");
            const thrown = [...source.matchAll(/throw new (Error|RangeError|TypeError)\(/g)];
            return thrown.some(
                (match) => match[1] !== "RangeError" || !(file in RANGE_ERROR_FILES),
            );
        });
        expect(offenders).toEqual([]);
    });

    it.each([
        [
            "an unsupported detector head",
            /Unsupported detector head/,
            () => Detector.create(new Uint8Array(0), { head: "ssd" as never }),
        ],
        [
            "an unsupported segmenter head",
            /Unsupported segmenter head/,
            () => Segmenter.create(new Uint8Array(0), { head: "mask" as never }),
        ],
    ])("reports %s as a ModelLoadError", async (_case, message, action) => {
        const error = await failureOf(action);
        expect(error).toBeInstanceOf(errors.ModelLoadError);
        expect((error as Error).message).toMatch(message);
    });

    it.each([
        ["Detector", () => Detector.create(new Uint8Array(0), { labels: ["a"] })],
        ["Classifier", () => Classifier.create(new Uint8Array(0), { labels: ["a"] })],
    ])("reports a %s output missing from the run as an InferenceError", async (task, create) => {
        const model = await create();
        const error = await failureOf(() => model.predict(image()));
        expect(error).toBeInstanceOf(errors.InferenceError);
        expect((error as Error).message).toBe(
            `${task} model output output0 missing from run() result.`,
        );
    });

    it.each([
        ["Detector", () => Detector.create(new Uint8Array(0), { labels: ["a"] })],
        ["Classifier", () => Classifier.create(new Uint8Array(0), { labels: ["a"] })],
    ])("reports a %s without outputs as an InferenceError", async (task, create) => {
        outputNames = [];
        const model = await create();
        const error = await failureOf(() => model.predict(image()));
        expect(error).toBeInstanceOf(errors.InferenceError);
        expect((error as Error).message).toBe(`${task} model has no outputs.`);
    });

    it("reports an empty classifier output as an InferenceError", async () => {
        cannedOutputs = { output0: new FakeTensor("float32", new Float32Array(0), [1, 0]) };
        const model = await Classifier.create(new Uint8Array(0), { labels: ["a"] });
        const error = await failureOf(() => model.predict(image()));
        expect(error).toBeInstanceOf(errors.InferenceError);
        expect((error as Error).message).toMatch(/no probabilities/);
    });

    it("reports a segmenter without prototypes as an InferenceError", async () => {
        cannedOutputs = { output0: new FakeTensor("float32", new Float32Array(6), [1, 6, 1]) };
        const model = await Segmenter.create(new Uint8Array(0), { labels: ["a"] });
        const error = await failureOf(() => model.predict(image()));
        expect(error).toBeInstanceOf(errors.InferenceError);
        expect((error as Error).message).toMatch(/one 3-D and one 4-D output/);
    });

    it.each([
        [
            "decodeYolo with too few channels",
            () => decodeYolo(new Float32Array(4), [1, 4, 1], anchorOptions),
        ],
        [
            "decodeYoloAnchors with a batch",
            () =>
                decodeYoloAnchors(new Float32Array(10), [2, 5, 1], {
                    ...anchorOptions,
                    numClasses: 1,
                }),
        ],
        [
            "decodeYoloAnchors with a wrong rank",
            () => decodeYoloAnchors(new Float32Array(5), [5], { ...anchorOptions, numClasses: 1 }),
        ],
        [
            "decodeYoloAnchors with too many classes",
            () =>
                decodeYoloAnchors(new Float32Array(5), [1, 5, 1], {
                    ...anchorOptions,
                    numClasses: 9,
                }),
        ],
        [
            "decodeYoloAnchors with a short buffer",
            () =>
                decodeYoloAnchors(new Float32Array(4), [1, 5, 1], {
                    ...anchorOptions,
                    numClasses: 1,
                }),
        ],
        [
            "decodeYoloSeg with batched prototypes",
            () =>
                decodeYoloSeg(
                    new Float32Array(6),
                    [1, 6, 1],
                    new Float32Array(2),
                    [2, 1, 1, 1],
                    segOptions,
                ),
        ],
        [
            "decodeYoloSeg with a wrong prototype rank",
            () =>
                decodeYoloSeg(
                    new Float32Array(6),
                    [1, 6, 1],
                    new Float32Array(1),
                    [1, 1],
                    segOptions,
                ),
        ],
        [
            "decodeYoloSeg without an anchor axis",
            () =>
                decodeYoloSeg(
                    new Float32Array(6),
                    [6],
                    new Float32Array(1),
                    [1, 1, 1, 1],
                    segOptions,
                ),
        ],
        [
            "decodeYoloSeg with a mismatched channel count",
            () =>
                decodeYoloSeg(
                    new Float32Array(9),
                    [1, 9, 1],
                    new Float32Array(1),
                    [1, 1, 1, 1],
                    segOptions,
                ),
        ],
        [
            "decodeYoloSeg with a short prototype buffer",
            () =>
                decodeYoloSeg(
                    new Float32Array(6),
                    [1, 6, 1],
                    new Float32Array(1),
                    [1, 1, 2, 2],
                    segOptions,
                ),
        ],
    ])("reports %s as an InferenceError", async (_case, action) => {
        expect(await failureOf(action)).toBeInstanceOf(errors.InferenceError);
    });

    it.each([
        ["resize to an empty target", () => resize(image(), 0, 32)],
        ["a letterbox pipeline with an empty target", () => new LetterboxPipeline(0, 32)],
        ["a resize pipeline with an empty target", () => new ResizePipeline(32, 0)],
        ["toCHW with a short buffer", () => toCHW(new Float32Array(5), 2, 1)],
        ["fromCv2 with a short buffer", () => fromCv2(new Uint8Array(5), 2, 1)],
    ])("reports %s as an ImageLoadError", async (_case, action) => {
        expect(await failureOf(action)).toBeInstanceOf(errors.ImageLoadError);
    });
});
