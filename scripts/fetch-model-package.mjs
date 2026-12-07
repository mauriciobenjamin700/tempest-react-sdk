#!/usr/bin/env node
// @ts-check

import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Fill a model package's `model/` folder from its `model.json`, ready for
 * packing and publishing.
 *
 * Each model package under `models/` (e.g. `tempest-whisper-base`) commits
 * only its manifest: the Hugging Face repo, a pinned revision and every
 * file's size and SHA-256. The bytes are fetched here, at that revision, and
 * a file whose size or hash differs from the manifest stops the script, so
 * what reaches npm is exactly what the manifest names. A file already on
 * disk with the right hash is kept, and downloads go to `<file>.part` first,
 * so an interrupted run never leaves a truncated file that passes for done.
 *
 * Usage: `node scripts/fetch-model-package.mjs models/whisper-base`.
 */

/**
 * @typedef {{ path: string, size: number, sha256: string }} ModelFile
 * @typedef {{ source: string, revision: string, files: ModelFile[] }} ModelManifest
 */

/**
 * SHA-256 of a file on disk.
 *
 * @param {string} path Absolute path.
 * @returns {Promise<string>} Lowercase hex digest.
 */
async function sha256Of(path) {
    const hash = createHash("sha256");
    await pipeline(createReadStream(path), hash);
    return hash.digest("hex");
}

/**
 * Whether the file on disk already matches the manifest entry.
 *
 * @param {string} path Absolute path.
 * @param {ModelFile} file Manifest entry.
 * @returns {Promise<boolean>} `true` when size and hash both match.
 */
async function matches(path, file) {
    try {
        if ((await stat(path)).size !== file.size) return false;
    } catch {
        return false;
    }
    return (await sha256Of(path)) === file.sha256;
}

/**
 * Download one manifest file at the pinned revision and verify it.
 *
 * @param {ModelManifest} manifest The package manifest.
 * @param {ModelFile} file The entry to fetch.
 * @param {string} target The package's `model/` folder.
 * @returns {Promise<void>}
 * @throws {Error} When the download fails or the bytes do not match.
 */
async function fetchFile(manifest, file, target) {
    const dest = join(target, file.path);
    if (await matches(dest, file)) return;
    const url = `https://huggingface.co/${manifest.source}/resolve/${manifest.revision}/${file.path}`;
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`);
    await mkdir(dirname(dest), { recursive: true });
    const partial = `${dest}.part`;
    await pipeline(
        Readable.fromWeb(/** @type {never} */ (response.body)),
        createWriteStream(partial),
    );
    if (!(await matches(partial, file))) {
        await rm(partial, { force: true });
        throw new Error(`${file.path}: size or SHA-256 differs from model.json`);
    }
    await rename(partial, dest);
    console.log(`fetched ${file.path} (${file.size} bytes)`);
}

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/fetch-model-package.mjs models/<name>");
    process.exit(2);
}
const root = resolve(dir);
/** @type {ModelManifest} */
const manifest = JSON.parse(await readFile(join(root, "model.json"), "utf8"));
for (const file of manifest.files) await fetchFile(manifest, file, join(root, "model"));
console.log(
    `${manifest.source}@${manifest.revision.slice(0, 7)}: ${manifest.files.length} files verified`,
);
