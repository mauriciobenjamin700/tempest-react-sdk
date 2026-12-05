/**
 * Measure how much a cosmetic edit moves a size check, per compression (#778).
 *
 * Bundles the entry with the options `@size-limit/esbuild` uses (bundle, minify,
 * tree-shake, the check's `ignore` as externals, stylesheets as empty modules,
 * the outbox's lazy tus client external — the two plugins of `.size-limit.js`),
 * so the base brotli is the byte count `npx size-limit` reports plus its fixed
 * 16 B empty-project offset. Then it applies 20 seeded random edits of each kind
 * to the minified output and prints the spread of the delta in minified, gzip
 * (level 9) and brotli (quality 11) bytes — the two compressions size-limit uses.
 *
 * The edits survive minification on purpose, as a renamed property or an edited
 * message does in real code: renaming a property, changing one letter of a
 * string, adding a word to a string.
 *
 *     npm run build
 *     node scripts/size-noise.mjs dist/tempest-react-sdk.js
 *     node scripts/size-noise.mjs dist/tempest-react-sdk.cjs
 *     node scripts/size-noise.mjs "{ Button, Input }"
 *
 * A first argument in braces is measured as named imports from the root barrel.
 */
import { readFileSync } from "node:fs";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { build } from "esbuild";

const ROOT = new URL("..", import.meta.url).pathname;
const SAMPLES = 20;
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

/** @type {{ name: string, ignore?: string[] }[]} */
const checks = JSON.parse(readFileSync(`${ROOT}.size-limit.checks.json`, "utf8"));
const barrel = checks.find((check) => check.name.startsWith("ceiling: full barrel ESM"));

/** Stylesheets as empty modules and the lazy tus client external, as `.size-limit.js` does. */
const sizeLimitPlugins = {
    name: "size-noise-size-limit-plugins",
    setup(builder) {
        builder.onResolve({ filter: /\.css$/ }, (args) => ({
            path: args.path,
            namespace: "empty",
        }));
        builder.onLoad({ filter: /.*/, namespace: "empty" }, () => ({
            contents: "",
            loader: "js",
        }));
        builder.onResolve({ filter: /http\/resumable-upload\.js$/ }, (args) =>
            args.kind === "dynamic-import" ? { path: args.path, external: true } : undefined,
        );
    },
};

/**
 * Bundle an entry the way the size checks do.
 *
 * @param {string} entry - A path under the repo, or `{ A, B }` for named imports.
 * @returns {Promise<string>} The minified bundle.
 */
async function bundle(entry) {
    const input = entry.startsWith("{")
        ? {
              stdin: {
                  contents: `export ${entry} from "./dist/tempest-react-sdk.js";`,
                  resolveDir: ROOT,
              },
          }
        : { entryPoints: [`${ROOT}${entry}`] };
    const result = await build({
        ...input,
        bundle: true,
        minifyIdentifiers: true,
        minifySyntax: true,
        minifyWhitespace: true,
        treeShaking: true,
        write: false,
        outdir: "/size-noise",
        external: barrel?.ignore ?? [],
        plugins: [sizeLimitPlugins],
        logLevel: "silent",
    });
    const output = result.outputFiles.find((file) => file.path.endsWith(".js"));
    if (!output) throw new Error(`esbuild produced no JavaScript for ${entry}`);
    return output.text;
}

/**
 * The three sizes of a text.
 *
 * @param {string} text - The bundle.
 * @returns {{ minified: number, gzip: number, brotli: number }} Bytes.
 */
function sizes(text) {
    const buffer = Buffer.from(text);
    return {
        minified: buffer.length,
        gzip: gzipSync(buffer, { level: 9 }).length,
        brotli: brotliCompressSync(buffer, {
            params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
        }).length,
    };
}

/**
 * A seeded generator, so a run is reproducible.
 *
 * @param {number} seed - The start state.
 * @returns {() => number} A function returning numbers in [0, 1).
 */
function random(seed) {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state / 0x80000000;
    };
}

/**
 * The cosmetic edits, each a function from the bundle to an edited bundle.
 *
 * @param {string} text - The bundle.
 * @param {() => number} next - The random source.
 * @returns {Record<string, () => string>} One edit per kind.
 */
function edits(text, next) {
    const pick = (items) => items[Math.floor(next() * items.length)];
    const letter = () => ALPHABET[Math.floor(next() * ALPHABET.length)];
    const properties = [...new Set([...text.matchAll(/\.([a-zA-Z_]{7,})\b/g)].map((m) => m[1]))];
    const strings = [...text.matchAll(/"([A-Za-z ,.]{20,60})"/g)].map((m) => m[1]);
    return {
        "rename property": () => {
            const name = pick(properties);
            const fresh = Array.from(name, letter).join("");
            return text.replace(new RegExp(`\\b${name}\\b`, "g"), fresh);
        },
        "one letter in a string": () => {
            const value = pick(strings);
            const at = Math.floor(next() * value.length);
            return text.replace(
                `"${value}"`,
                `"${value.slice(0, at)}${letter()}${value.slice(at + 1)}"`,
            );
        },
        "a word added to a string": () => {
            const value = pick(strings);
            return text.replace(`"${value}"`, `"${value} again"`);
        },
    };
}

/**
 * Format the spread of a list of deltas.
 *
 * @param {number[]} values - Deltas in bytes.
 * @returns {string} `min..max (mean m)`.
 */
function spread(values) {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return `${Math.min(...values)}..${Math.max(...values)} (mean ${mean.toFixed(1)})`;
}

const entry = process.argv[2] ?? "dist/tempest-react-sdk.js";
const text = await bundle(entry);
const base = sizes(text);
console.log(`${entry}: ${JSON.stringify(base)}`);
const next = random(12345);
for (const [kind, edit] of Object.entries(edits(text, next))) {
    const deltas = { minified: [], gzip: [], brotli: [] };
    for (let sample = 0; sample < SAMPLES; sample += 1) {
        const edited = sizes(edit());
        for (const key of Object.keys(deltas)) deltas[key].push(edited[key] - base[key]);
    }
    console.log(
        `${kind.padEnd(26)} minified ${spread(deltas.minified)} | gzip ${spread(deltas.gzip)} | brotli ${spread(deltas.brotli)}`,
    );
}
