import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn(async (_bytes: Uint8Array, _options: unknown) => ({
    run: vi.fn(),
    release: vi.fn(async () => undefined),
}));

const env = { wasm: { wasmPaths: undefined as unknown } };

vi.mock("onnxruntime-web", () => ({
    InferenceSession: { create: (bytes: Uint8Array, options: unknown) => create(bytes, options) },
    Tensor: class {},
    env,
}));

import { configureOrtAssets } from "./index";
import { loadWhisper } from "./whisper";

const FILES: Record<string, unknown> = {
    "config.json": {
        decoder_layers: 4,
        decoder_attention_heads: 6,
        d_model: 384,
        num_mel_bins: 80,
    },
    "generation_config.json": {
        decoder_start_token_id: 50258,
        eos_token_id: 50257,
        no_timestamps_token_id: 50363,
        lang_to_id: { "<|pt|>": 50267 },
        task_to_id: { transcribe: 50359 },
        suppress_tokens: [],
        begin_suppress_tokens: [],
    },
    "tokenizer.json": { model: { vocab: {} } },
};

let requested: string[] = [];

/**
 * A Cache Storage that finds nothing and refuses every store, as Chrome on
 * Android does with a large entry (#955).
 *
 * @returns The stand-in for `caches`.
 */
function refusingCaches() {
    return {
        open: async () => ({
            match: async () => undefined,
            put: async () => {
                throw new DOMException("Unexpected internal error.", "UnknownError");
            },
        }),
    };
}

/**
 * The file each session was built from, and the providers it was given, in creation order.
 *
 * @returns One entry per `InferenceSession.create` call.
 */
function sessionsCreated(): { file: string; providers: unknown }[] {
    return create.mock.calls.map(([bytes, options]) => ({
        file: new TextDecoder().decode(bytes),
        providers: (options as { executionProviders: unknown }).executionProviders,
    }));
}

beforeEach(() => {
    requested = [];
    create.mockClear();
    vi.stubGlobal("caches", undefined);
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            requested.push(url);
            const name = url.replace("https://cdn.example/whisper-tiny/", "");
            const body = name in FILES ? JSON.stringify(FILES[name]) : name;
            return new Response(body, { headers: { "content-length": String(body.length) } });
        }),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("loadWhisper", () => {
    it("fetches the int8 export by default and builds both sessions on wasm", async () => {
        const model = await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny/" });
        expect(requested).toEqual(
            expect.arrayContaining([
                "https://cdn.example/whisper-tiny/onnx/encoder_model_int8.onnx",
                "https://cdn.example/whisper-tiny/onnx/decoder_model_merged_int8.onnx",
                "https://cdn.example/whisper-tiny/tokenizer.json",
            ]),
        );
        expect(create).toHaveBeenCalledTimes(2);
        expect(create.mock.calls[0]?.[1]).toEqual({ executionProviders: ["wasm"] });
        expect(model).toMatchObject({ dtype: "int8", providers: ["wasm"] });
        expect(sessionsCreated()).toEqual([
            { file: "onnx/encoder_model_int8.onnx", providers: ["wasm"] },
            { file: "onnx/decoder_model_merged_int8.onnx", providers: ["wasm"] },
        ]);
        expect(model.sessions).toEqual({
            encoder: { dtype: "int8", providers: ["wasm"] },
            decoder: { dtype: "int8", providers: ["wasm"] },
        });
    });

    it("runs the encoder in fp16 on WebGPU and the decoder in int8 on wasm when asked per session", async () => {
        const model = await loadWhisper({
            baseUrl: "https://cdn.example/whisper-tiny",
            encoder: { dtype: "fp16", providers: ["webgpu"] },
        });
        expect(sessionsCreated()).toEqual([
            { file: "onnx/encoder_model_fp16.onnx", providers: ["webgpu"] },
            { file: "onnx/decoder_model_merged_int8.onnx", providers: ["wasm"] },
        ]);
        expect(requested).not.toContain(
            "https://cdn.example/whisper-tiny/onnx/encoder_model_int8.onnx",
        );
        expect(model.sessions).toEqual({
            encoder: { dtype: "fp16", providers: ["webgpu"] },
            decoder: { dtype: "int8", providers: ["wasm"] },
        });
        expect(model).toMatchObject({ dtype: "int8", providers: ["wasm"] });
    });

    it("lets a session override only what it names, the rest coming from the top level", async () => {
        const model = await loadWhisper({
            baseUrl: "https://cdn.example/whisper-tiny",
            dtype: "fp16",
            providers: ["webgpu", "wasm"],
            decoder: { dtype: "int8", providers: ["wasm"] },
            encoder: { providers: ["webgpu"] },
        });
        expect(sessionsCreated()).toEqual([
            { file: "onnx/encoder_model_fp16.onnx", providers: ["webgpu"] },
            { file: "onnx/decoder_model_merged_int8.onnx", providers: ["wasm"] },
        ]);
        expect(model).toMatchObject({ dtype: "int8", providers: ["wasm"] });

        create.mockClear();
        await loadWhisper({
            baseUrl: "https://cdn.example/whisper-tiny",
            dtype: "fp32",
            decoder: { providers: ["webgpu"] },
        });
        expect(sessionsCreated()).toEqual([
            { file: "onnx/encoder_model.onnx", providers: ["wasm"] },
            { file: "onnx/decoder_model_merged.onnx", providers: ["webgpu"] },
        ]);
    });

    it("loads the fp32 files without a suffix, on the providers asked for", async () => {
        await loadWhisper({
            baseUrl: "https://cdn.example/whisper-tiny",
            dtype: "fp32",
            providers: ["webgpu", "wasm"],
        });
        expect(requested).toContain("https://cdn.example/whisper-tiny/onnx/encoder_model.onnx");
        expect(create.mock.calls[0]?.[1]).toEqual({ executionProviders: ["webgpu", "wasm"] });
    });

    it("reports a refused cache store per file and still loads (#955)", async () => {
        vi.stubGlobal("caches", refusingCaches());
        const onCacheError = vi.fn();
        const model = await loadWhisper({
            baseUrl: "https://cdn.example/whisper-tiny",
            onCacheError,
        });
        expect(model.dtype).toBe("int8");
        expect(onCacheError).toHaveBeenCalledTimes(5);
        expect(onCacheError).toHaveBeenCalledWith({
            file: "onnx/decoder_model_merged_int8.onnx",
            error: expect.objectContaining({ name: "UnknownError" }),
        });
    });

    it("reports download progress per file", async () => {
        const progress = vi.fn();
        await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny", onProgress: progress });
        expect(progress).toHaveBeenCalledWith({
            file: "onnx/encoder_model_int8.onnx",
            loaded: "onnx/encoder_model_int8.onnx".length,
            total: "onnx/encoder_model_int8.onnx".length,
        });
    });

    it("points the runtime at the served .wasm binaries", async () => {
        await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny", ortAssetsUrl: "/ort" });
        expect(env.wasm.wasmPaths).toBe("/ort/");
    });

    it("falls back to the folder configureOrtAssets set", async () => {
        env.wasm.wasmPaths = undefined;
        configureOrtAssets("/runtime/");
        await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny" });
        expect(env.wasm.wasmPaths).toBe("/runtime/");
    });

    it("asks for persistent storage only when told to", async () => {
        const persist = vi.fn(async () => true);
        vi.stubGlobal("navigator", { ...navigator, storage: { persist } });
        await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny" });
        expect(persist).not.toHaveBeenCalled();
        await loadWhisper({ baseUrl: "https://cdn.example/whisper-tiny", persistStorage: true });
        expect(persist).toHaveBeenCalledTimes(1);
    });

    it("hands loading to the worker with the page's runtime folder, fetching nothing on the page", async () => {
        const posted: { type: string; options?: unknown }[] = [];
        let reply: (event: { data: unknown }) => void = () => undefined;
        const worker = {
            addEventListener: (_type: string, listener: (event: { data: unknown }) => void) =>
                (reply = listener),
            postMessage: (message: { id: number; type: string; options?: unknown }) => {
                posted.push(message);
                queueMicrotask(() =>
                    reply({
                        data: {
                            id: message.id,
                            type: "loaded",
                            dtype: "int8",
                            providers: ["wasm"],
                        },
                    }),
                );
            },
        };
        configureOrtAssets("/ort/");
        const model = await loadWhisper({
            baseUrl: "/models/whisper-base",
            worker: worker as never,
        });
        expect(model.dtype).toBe("int8");
        expect(posted[0]).toEqual({
            id: 1,
            type: "load",
            options: { baseUrl: "/models/whisper-base", ortAssetsUrl: "/ort/" },
        });
        expect(requested).toEqual([]);

        await loadWhisper({
            baseUrl: "/models/whisper-base",
            ortAssetsUrl: "/cdn/ort/",
            worker: worker as never,
        });
        expect(posted[1]?.options).toEqual({
            baseUrl: "/models/whisper-base",
            ortAssetsUrl: "/cdn/ort/",
        });

        await loadWhisper({
            baseUrl: "/models/whisper-tiny",
            encoder: { dtype: "fp16", providers: ["webgpu"] },
            decoder: { dtype: "int8", providers: ["wasm"] },
            worker: worker as never,
        });
        expect(posted[2]?.options).toEqual({
            baseUrl: "/models/whisper-tiny",
            ortAssetsUrl: "/ort/",
            encoder: { dtype: "fp16", providers: ["webgpu"] },
            decoder: { dtype: "int8", providers: ["wasm"] },
        });
    });
});
