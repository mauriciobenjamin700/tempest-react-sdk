#!/usr/bin/env node
// @ts-check

/**
 * Regenerates `src/utils/zip-best-fit.ts`: the code points that Windows best-fit
 * conversion turns into `.`, `/`, `\` or `:` and that NFKC does not already fold
 * (issue #885, after #657).
 *
 * Source: Microsoft's `WindowsBestFit` tables published by Unicode
 * (`https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/`),
 * every file that directory lists — the SBCS ANSI pages 874 and 1250–1258 and the
 * DBCS pages 932, 936, 949, 950 and 1361. The OEM pages (437, 850, 860) are not
 * published there, so they are not read. Each file is pinned by SHA-256, size
 * capped and parsed strictly as untrusted input: only the `WCTABLE` section is
 * read, every line in it must be two hex numbers (or blank), and the entry
 * count must match the one the header declares. Nothing in the files is
 * evaluated.
 *
 * Besides the table, the run checks the two facts `createZip`'s guard relies on
 * and fails if a table breaks them:
 *
 * - every ASCII code point maps to itself, so an ASCII character never becomes
 *   another one (the drive-letter rule refuses any non-ASCII first character
 *   followed by a colon instead of carrying the letter mappings);
 * - no code point maps to two different path characters across tables.
 *
 * It also prints, per table, how many non-ASCII code points land on each path
 * character and on an ASCII letter — the measurement in the #885 PR.
 *
 * Usage:
 *   node scripts/gen-zip-best-fit.mjs [--tables DIR]           # write the table
 *   node scripts/gen-zip-best-fit.mjs [--tables DIR] --check   # exit 1 if stale
 *
 * `DIR` defaults to `scripts/.bestfit-cache/` (git-ignored); a pinned file
 * missing from it is downloaded there. `--check` never downloads.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "src/utils/zip-best-fit.ts");
const BASE_URL = "https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/";

/** SHA-256 of every table the directory listed on 06/12/2026. */
const PINNED = {
    "bestfit874.txt": "663f43ca662e037c4534cb16298b560f29ce29c27b49b3589601ec3d97dd89fd",
    "bestfit932.txt": "2614cfea35c3c86c41d33198793a84ca44edee3cf0ee0013a61a43fba4ece331",
    "bestfit936.txt": "e5070a2d6ad26619f5872ddbe64d3381c11620af5adbb04cda0f0abb1a91fdae",
    "bestfit949.txt": "50e13b60ea8fda66a8223ecc85270e0f182303222244e2345d3d57f3e839d20a",
    "bestfit950.txt": "cf8c23389a42a226ea707f7ec32c665556d1fc3364db25bd765ce64d54eaee2a",
    "bestfit1250.txt": "cef9f171e67b09445bcb3f9ffccdc89418250ff825f1bd2d29a92d2074d7a53b",
    "bestfit1251.txt": "59ec85612ff908d9da0e877893c935941e56b13a2882b4fb9c9599be3d1ce4e7",
    "bestfit1252.txt": "72ea23c939c5b26fae7aded0207b327e2f3902d7d3c168d7087f5cfc38ee76a9",
    "bestfit1253.txt": "ea80c442aff7f09b36da6335f85f8e527f51c146beeb9825ec00d1b6ca99a99e",
    "bestfit1254.txt": "3d02512087634dc493b720992b590277736ffb2d5b0b665d69b6b9727e2c361a",
    "bestfit1255.txt": "fdd4bdda74f6571d89171b0070ac052cd3714c395dc3d1799bcd5e4a4da6f83a",
    "bestfit1256.txt": "745c447ada04a838da8bea406c13f446c7453b6371e8c6c7863a632443d56007",
    "bestfit1257.txt": "b8c5d7f3b8c25c3d5625d44dd3d6ee7a06e652ddf77373d050282c1cb7517366",
    "bestfit1258.txt": "5d52a9357b7d6b5b5014ed5a51be0ff9809b0c33625793d2a4feaf502e0682f1",
    "bestfit1361.txt": "7dcda2d5d2cfc5ddf43757d589a0106e020ef0d9b84de47f08e18297ae0fe1ec",
};

/** Upper bound on one table; the largest pinned file (949) is 1.27 MB. */
const MAX_BYTES = 4_000_000;

/** The ASCII characters an extractor reads as part of a path's shape. */
const PATH_CHARS = [".", "/", "\\", ":"];

/**
 * Read a pinned table from `dir`, downloading it there when allowed and missing.
 *
 * @param {string} dir - Directory holding the tables.
 * @param {string} name - File name.
 * @param {boolean} download - Whether a missing file may be fetched.
 * @returns {Promise<Buffer>} The verified bytes.
 */
async function pinnedTable(dir, name, download) {
    const path = resolve(dir, name);
    let bytes;
    if (existsSync(path)) {
        bytes = readFileSync(path);
    } else {
        if (!download) throw new Error(`${name}: missing from ${dir}`);
        const response = await fetch(`${BASE_URL}${name}`);
        if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
    }
    if (bytes.length > MAX_BYTES) throw new Error(`${name}: ${bytes.length} bytes`);
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== PINNED[/** @type {keyof typeof PINNED} */ (name)]) {
        throw new Error(`${name}: sha256 ${digest} is not the pinned one`);
    }
    if (!existsSync(path)) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(path, bytes);
    }
    return bytes;
}

/**
 * The `WCTABLE` of one table: Unicode code point to code page value.
 *
 * @param {string} name - File name, for errors and the header check.
 * @param {Buffer} bytes - The file.
 * @returns {Map<number, number>} The mapping.
 */
function wcTable(name, bytes) {
    const lines = bytes.toString("latin1").split(/\r?\n/);
    const codePage = /^bestfit(\d+)\.txt$/.exec(name)?.[1];
    if (!new RegExp(`^CODEPAGE\\s+${codePage}\\b`).test(lines[0] ?? "")) {
        throw new Error(`${name}: header is not CODEPAGE ${codePage}`);
    }
    const start = lines.findIndex((line) => /^WCTABLE\s+\d+\s*$/.test(line));
    if (start === -1) throw new Error(`${name}: no WCTABLE`);
    const declared = Number(/\d+/.exec(lines[start])?.[0]);
    const table = new Map();
    for (const line of lines.slice(start + 1)) {
        if (/^ENDCODEPAGE\b/.test(line)) break;
        if (line.trim() === "") continue;
        const match = /^0x([0-9a-fA-F]{4})\s+0x([0-9a-fA-F]{2,4})(?:\s|$)/.exec(line);
        if (!match) throw new Error(`${name}: unexpected WCTABLE line ${JSON.stringify(line)}`);
        const codePoint = parseInt(match[1], 16);
        if (table.has(codePoint)) throw new Error(`${name}: U+${match[1]} listed twice`);
        table.set(codePoint, parseInt(match[2], 16));
    }
    if (table.size !== declared) {
        throw new Error(`${name}: WCTABLE declares ${declared}, has ${table.size}`);
    }
    return table;
}

/**
 * `U+XXXX` for a code point.
 *
 * @param {number} codePoint - The code point.
 * @returns {string} The label.
 */
function label(codePoint) {
    return `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
}

/**
 * The generated module, formatted the way Prettier leaves it.
 *
 * @param {Map<number, string>} lookAlikes - Code point to path character.
 * @returns {string} The file.
 */
function render(lookAlikes) {
    const entries = [...lookAlikes]
        .sort(([a], [b]) => a - b)
        .map(([codePoint, char]) => {
            const key = `\\u${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
            return `    "${key}": ${JSON.stringify(char)},`;
        });
    return `// GENERATED by scripts/gen-zip-best-fit.mjs — do not edit.

/**
 * Characters that Windows best-fit conversion turns into a path separator, a
 * dot or a colon, and that NFKC leaves alone.
 *
 * Ported from Microsoft's \`WindowsBestFit\` tables' \`WCTABLE\`
 * (\`${BASE_URL}\`):
 * every code point that \`bestfit874\`, \`bestfit932\`, \`bestfit936\`,
 * \`bestfit949\`, \`bestfit950\`, \`bestfit1250\`–\`bestfit1258\` and \`bestfit1361\`
 * map to \`0x2E\`, \`0x2F\`, \`0x5C\` or \`0x3A\`, minus the ones NFKC already
 * folds to the same character (\`U+FF0E\`, \`U+FF0F\`, \`U+FF1A\`, \`U+FF3C\`). An
 * extractor that converts entry names to the ANSI code page with best-fit —
 * the default of \`WideCharToMultiByte\` — writes these as the ASCII character,
 * so \`..\\u2215evil.sh\` lands as \`../evil.sh\` (security audit run-16 §6, #657).
 *
 * Those files are every table Unicode publishes there; the OEM pages (437,
 * 850, 860) are not among them (#885). Regenerate and compare with
 * \`node scripts/gen-zip-best-fit.mjs --check\`.
 */
export const BEST_FIT_PATH_LOOK_ALIKES: Readonly<Record<string, string>> = {
${entries.join("\n")}
};
`;
}

/** Entry point. */
async function main() {
    const check = process.argv.includes("--check");
    const at = process.argv.indexOf("--tables");
    const dir = at === -1 ? resolve(ROOT, "scripts/.bestfit-cache") : resolve(process.argv[at + 1]);
    /** @type {Map<number, string>} */
    const lookAlikes = new Map();
    for (const name of Object.keys(PINNED)) {
        const table = wcTable(name, await pinnedTable(dir, name, !check));
        const counts = Object.fromEntries([...PATH_CHARS, "letter"].map((key) => [key, 0]));
        for (const [codePoint, value] of table) {
            if (codePoint < 0x80) {
                if (value !== codePoint) {
                    throw new Error(
                        `${name}: ASCII ${label(codePoint)} maps to 0x${value.toString(16)}`,
                    );
                }
                continue;
            }
            if (value >= 0x80) continue;
            const char = String.fromCharCode(value);
            if (/[A-Za-z]/.test(char)) counts.letter += 1;
            if (!PATH_CHARS.includes(char)) continue;
            counts[char] += 1;
            if (String.fromCodePoint(codePoint).normalize("NFKC") === char) continue;
            const known = lookAlikes.get(codePoint);
            if (known !== undefined && known !== char) {
                throw new Error(`${label(codePoint)} maps to ${known} and to ${char}`);
            }
            lookAlikes.set(codePoint, char);
        }
        process.stderr.write(`${name}: ${JSON.stringify(counts)}\n`);
    }
    const text = render(lookAlikes);
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    process.stderr.write(`${lookAlikes.size} look-alikes outside NFKC\n`);
    if (check) {
        if (current !== text) {
            process.stderr.write(`${OUT} is stale: run node scripts/gen-zip-best-fit.mjs\n`);
            process.exit(1);
        }
        return;
    }
    writeFileSync(OUT, text);
}

await main();
