#!/usr/bin/env node
// @ts-check

/**
 * Measure `/speech` on a real phone: an HTTPS server on the LAN that a phone
 * opens in its own browser, no `adb` and no cable.
 *
 * The page (`scripts/bench-device-page.js`) runs Whisper and YAMNet from the
 * built `dist/speech.js` on the phone and posts every result back here; each
 * one is appended to `$OUT_DIR/results.jsonl` and summarised on stdout. It can
 * also record phrases with the microphone, transcribe them on the phone and
 * upload the audio, so the same recordings feed `scripts/bench-whisper-wer.mjs`
 * (`$OUT_DIR/recordings/` with its `transcripts.tsv`).
 *
 * Why HTTPS: microphone, WebGPU, Cache Storage and ONNX Runtime's threads
 * (SharedArrayBuffer, behind COOP/COEP) all need a secure context, and
 * `http://<lan-ip>` is not one. The certificate is self-signed and generated
 * with `openssl` on the first run; the phone warns once ("Advanced" →
 * "Proceed"). Every route lives under a random token, so another device on the
 * network that finds the port gets a 404. The token is kept in `$OUT_DIR/token`,
 * so the phone's link survives a restart of this server.
 *
 * Model layout under `$MODELS_DIR` (download commands in
 * `e2e/speech-whisper.spec.ts` and `src/speech/sound-classifier.yamnet.test.ts`):
 * `whisper-tiny/`, `whisper-base/` (onnx-community export, `int8` and
 * optionally `fp16`), `yamnet/yamnet.onnx` + `yamnet_class_map.csv`, and
 * `jfk.flac` (11 s of speech, from openai/whisper's tests).
 *
 * Usage:
 *
 *     npm run build
 *     MODELS_DIR=/tmp/models OUT_DIR=/tmp/bench-device node scripts/bench-device.mjs
 *
 * Optional: `PORT` (default `8443`), `HOST` (default: the first private IPv4
 * address of this machine), `OUT_DIR` (default `~/.cache/tempest-bench-device`,
 * outside the repo so `prettier --check .` and ESLint never read the results).
 */

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { homedir, networkInterfaces } from "node:os";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODELS_DIR = process.env.MODELS_DIR;
const OUT_DIR = process.env.OUT_DIR ?? join(homedir(), ".cache", "tempest-bench-device");
const PORT = Number(process.env.PORT ?? 8443);
if (!MODELS_DIR) {
    console.error("bench-device: set MODELS_DIR (see the header of this script)");
    process.exit(1);
}

/** Upload ceiling for one recording: 30 s of Opus is well under 1 MB. */
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * The first private IPv4 address of this machine, the one a phone on the same
 * Wi-Fi reaches.
 *
 * @returns {string} The address, or `127.0.0.1` when there is none.
 */
function lanAddress() {
    for (const entries of Object.values(networkInterfaces())) {
        for (const entry of entries ?? []) {
            if (entry.family !== "IPv4" || entry.internal) continue;
            if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address))
                return entry.address;
        }
    }
    return "127.0.0.1";
}

const HOST = process.env.HOST ?? lanAddress();
const RECORDINGS = join(OUT_DIR, "recordings");
mkdirSync(RECORDINGS, { recursive: true });
const TOKEN_FILE = join(OUT_DIR, "token");
if (!existsSync(TOKEN_FILE)) writeFileSync(TOKEN_FILE, randomBytes(9).toString("base64url"));
const TOKEN = readFileSync(TOKEN_FILE, "utf8").trim();
const PREFIX = `/${TOKEN}`;

/**
 * A self-signed certificate for `HOST`, made once per address and kept in
 * `OUT_DIR`, so the phone's "proceed" holds across restarts.
 *
 * @returns {{ key: Buffer, cert: Buffer }} The PEM key and certificate.
 */
function certificate() {
    const key = join(OUT_DIR, `key-${HOST}.pem`);
    const cert = join(OUT_DIR, `cert-${HOST}.pem`);
    if (!existsSync(key) || !existsSync(cert)) {
        execFileSync(
            "openssl",
            [
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-days",
                "30",
                "-subj",
                "/CN=tempest-bench-device",
                "-addext",
                `subjectAltName=IP:${HOST},IP:127.0.0.1`,
                "-keyout",
                key,
                "-out",
                cert,
            ],
            { stdio: "ignore" },
        );
    }
    return { key: readFileSync(key), cert: readFileSync(cert) };
}

/** @type {Record<string, string>} */
const TYPES = {
    html: "text/html; charset=utf-8",
    js: "text/javascript",
    mjs: "text/javascript",
    wasm: "application/wasm",
    json: "application/json",
    csv: "text/csv",
    flac: "audio/flac",
};

/**
 * Resolve a served path to a file inside one of the four roots, refusing
 * anything that climbs out of its root.
 *
 * @param {string} path - Request path, without the token prefix.
 * @returns {string | null} The file, or `null` when the path is not served.
 */
function resolveFile(path) {
    /** @type {Array<[string, string]>} */
    const roots = [
        ["/dist/", join(ROOT, "dist")],
        ["/ort/", join(ROOT, "node_modules/onnxruntime-web/dist")],
        ["/fflate/", join(ROOT, "node_modules/fflate")],
        ["/models/", MODELS_DIR ?? ""],
    ];
    for (const [mount, dir] of roots) {
        if (!path.startsWith(mount)) continue;
        const file = normalize(join(dir, path.slice(mount.length)));
        return file.startsWith(dir) && existsSync(file) ? file : null;
    }
    if (path === "/page.js") return join(ROOT, "scripts/bench-device-page.js");
    return null;
}

/**
 * Read a request body up to {@link MAX_UPLOAD_BYTES}.
 *
 * @param {import("node:http").IncomingMessage} request - The request.
 * @returns {Promise<Buffer>} The body.
 * @throws {Error} When the body is larger than the ceiling.
 */
async function body(request) {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_UPLOAD_BYTES) throw new Error("body too large");
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

/**
 * Print the part of a result worth reading in the terminal.
 *
 * @param {Record<string, any>} result - What the page posted.
 */
function summarise(result) {
    const ms = (/** @type {number | undefined} */ v) => (v == null ? "-" : `${Math.round(v)} ms`);
    if (result.kind === "device") {
        console.log(`device  ${JSON.stringify(result.device)}`);
    } else if (result.kind === "whisper") {
        console.log(
            `whisper ${result.model} ${result.dtype}/${result.providers} load ${ms(result.loadMs)} cached ${ms(result.cachedLoadMs)} ` +
                `transcribe ${ms(result.transcribeMs)} for ${ms(result.audioMs)} (rtf ${result.rtf?.toFixed(2)}, deadline ${result.missesDeadline ? "MISSED" : "ok"}) ` +
                `degenerate=${result.degenerate} "${result.text}"`,
        );
    } else if (result.kind === "yamnet") {
        console.log(
            `yamnet  load ${ms(result.loadMs)} classify ${ms(result.classifyMs)} for ${ms(result.audioMs)} top ${result.top}`,
        );
    } else if (result.kind === "recording") {
        console.log(
            `record  ${result.file} ${ms(result.audioMs)} "${result.reference}" → "${result.text}"`,
        );
    } else if (result.kind === "error") {
        console.log(
            `ERROR   ${result.step}: ${result.message} causes=${JSON.stringify(result.causes)} storage=${JSON.stringify(result.storage)}`,
        );
    }
}

const server = createServer(certificate(), async (request, response) => {
    response.setHeader("cross-origin-opener-policy", "same-origin");
    response.setHeader("cross-origin-embedder-policy", "require-corp");
    const url = new URL(request.url ?? "/", "https://bench");
    if (!url.pathname.startsWith(`${PREFIX}/`)) {
        response.statusCode = 404;
        response.end();
        return;
    }
    const path = decodeURIComponent(url.pathname.slice(PREFIX.length));
    try {
        if (request.method === "POST" && path === "/results") {
            const result = JSON.parse((await body(request)).toString("utf8"));
            appendFileSync(
                join(OUT_DIR, "results.jsonl"),
                `${JSON.stringify({ at: new Date().toISOString(), ...result })}\n`,
            );
            summarise(result);
            response.end("ok");
            return;
        }
        if (request.method === "POST" && path === "/recording") {
            const reference = (url.searchParams.get("reference") ?? "").replace(/[\t\n\r]/g, " ");
            const extension = url.searchParams.get("ext") === "mp4" ? "mp4" : "webm";
            const name = `${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
            writeFileSync(join(RECORDINGS, name), await body(request));
            appendFileSync(join(RECORDINGS, "transcripts.tsv"), `${name}\t${reference}\n`);
            response.setHeader("content-type", "application/json");
            response.end(JSON.stringify({ file: name }));
            return;
        }
        if (path === "/") {
            response.setHeader("content-type", TYPES.html);
            response.end(
                `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
                    `<title>bench-device</title>` +
                    `<script type="importmap">{"imports":{"onnxruntime-web":"${PREFIX}/ort/ort.bundle.min.mjs","fflate":"${PREFIX}/fflate/esm/browser.js"}}</script>` +
                    `<body data-prefix="${PREFIX}"><script type="module" src="${PREFIX}/page.js"></script></body>`,
            );
            return;
        }
        const file = resolveFile(path);
        if (!file) {
            response.statusCode = 404;
            response.end();
            return;
        }
        const content = readFileSync(file);
        response.setHeader(
            "content-type",
            TYPES[file.split(".").pop() ?? ""] ?? "application/octet-stream",
        );
        response.setHeader("content-length", content.length);
        response.setHeader("cache-control", "no-store");
        response.end(content);
    } catch (error) {
        response.statusCode = 400;
        response.end(String(error));
    }
});

server.listen(PORT, HOST, () => {
    console.log(`bench-device: open on the phone (same Wi-Fi):`);
    console.log(`  https://${HOST}:${PORT}${PREFIX}/`);
    console.log(`results → ${join(OUT_DIR, "results.jsonl")}, recordings → ${RECORDINGS}`);
});
