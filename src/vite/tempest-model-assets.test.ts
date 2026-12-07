/** @vitest-environment node */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tempestModelAssets } from "./tempest-model-assets";

type Hook = (...args: unknown[]) => unknown;

let root = "";

const WHISPER_FILES = [
    "config.json",
    "generation_config.json",
    "onnx/decoder_model_merged_int8.onnx",
    "onnx/encoder_model_int8.onnx",
    "tokenizer.json",
];

/**
 * A project root with a fake model package installed.
 *
 * @param name Package name.
 * @param files Files to put in its `model/` folder.
 */
function install(name: string, files: string[]): void {
    const pkg = join(root, "node_modules", name);
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
    for (const file of files) {
        mkdirSync(dirname(join(pkg, "model", file)), { recursive: true });
        writeFileSync(join(pkg, "model", file), `bytes of ${file}`);
    }
}

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "model-assets-"));
    writeFileSync(join(root, "package.json"), "{}");
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe("tempestModelAssets", () => {
    it("emits every model file under models/<name>/ in the build, dropping the tempest- prefix", () => {
        install("tempest-whisper-base", WHISPER_FILES);
        const plugin = tempestModelAssets({ from: "tempest-whisper-base" });
        (plugin.configResolved as Hook)({ root, base: "/" });
        const emitFile = vi.fn();
        (plugin.generateBundle as Hook).call({ emitFile });
        expect(
            emitFile.mock.calls.map(([file]) => (file as { fileName: string }).fileName),
        ).toEqual(WHISPER_FILES.map((name) => `models/whisper-base/${name}`));
        expect(String((emitFile.mock.calls[2]?.[0] as { source: Buffer }).source)).toBe(
            "bytes of onnx/decoder_model_merged_int8.onnx",
        );
    });

    it("serves them in dev under the base and a custom path, and passes anything else on", () => {
        install("tempest-whisper-base", WHISPER_FILES);
        const plugin = tempestModelAssets({ from: "tempest-whisper-base", path: "/stt/" });
        (plugin.configResolved as Hook)({ root, base: "/app" });
        let middleware: Hook = () => undefined;
        (plugin.configureServer as Hook)({ middlewares: { use: (fn: Hook) => (middleware = fn) } });

        const headers: Record<string, string> = {};
        const response = { setHeader: (k: string, v: string) => (headers[k] = v), end: vi.fn() };
        const next = vi.fn();
        middleware({ url: "/app/stt/onnx/encoder_model_int8.onnx?v=1" }, response, next);
        expect(headers["content-type"]).toBe("application/octet-stream");
        expect(String(response.end.mock.calls[0]?.[0])).toBe(
            "bytes of onnx/encoder_model_int8.onnx",
        );

        middleware({ url: "/app/stt/config.json" }, response, next);
        expect(headers["content-type"]).toBe("application/json");

        middleware({ url: "/app/stt/../package.json" }, response, next);
        middleware({ url: "/app/stt/onnx/encoder_model.onnx" }, response, next);
        middleware({ url: "/app/index.html" }, response, next);
        expect(next).toHaveBeenCalledTimes(3);
    });

    it("fails at startup naming the package when it is not installed", () => {
        const plugin = tempestModelAssets({ from: "tempest-whisper-base" });
        expect(() => (plugin.configResolved as Hook)({ root, base: "/" })).toThrow(
            /npm install tempest-whisper-base/,
        );
    });

    it("fails at startup when the package ships no model/ folder", () => {
        install("tempest-whisper-base", []);
        const plugin = tempestModelAssets({ from: "tempest-whisper-base" });
        expect(() => (plugin.configResolved as Hook)({ root, base: "/" })).toThrow(
            /has no files in .*model/,
        );
    });

    it("keeps models/whisper-base/model.json to the exact files loadWhisper fetches for int8", () => {
        const manifest = JSON.parse(
            readFileSync(join(process.cwd(), "models", "whisper-base", "model.json"), "utf8"),
        ) as { revision: string; files: { path: string; size: number; sha256: string }[] };
        expect(manifest.files.map((file) => file.path).sort()).toEqual(WHISPER_FILES);
        expect(manifest.revision).toMatch(/^[0-9a-f]{40}$/);
        for (const file of manifest.files) {
            expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
            expect(file.size).toBeGreaterThan(0);
        }
    });
});
