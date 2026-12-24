/**
 * Size budgets, with the per-slice CSS excluded from the JavaScript numbers.
 *
 * The limits themselves live in `.size-limit.checks.json`; this file is only the
 * measurement fix, and it exists because of one thing esbuild does not do.
 *
 * The bundler is esbuild through `@size-limit/esbuild` + `@size-limit/file`, named
 * explicitly: since size-limit 14 the `preset-small-lib` bundles with rolldown,
 * which measures differently (no CSS at all, different chunking) — see
 * `docs/internal/decisions.md`, section Dependências.
 *
 * Since every `*.module.js` imports its own stylesheet, a bundler has to decide
 * whether an unreached module's CSS import can go. `sideEffects: ["**\/*.css"]` in
 * `package.json` is what tells it the JavaScript is free of side effects, so the
 * import goes with the module — measured in a real app: `{ cn }` builds to 436 B
 * with no stylesheet emitted at all, and mounting `Button`, `Card` and `Badge`
 * emits the CSS of those three and no other.
 *
 * These checks import `./dist/...` by path rather than by package name, so nothing
 * resolves through `node_modules` and esbuild never reads that `sideEffects` field.
 * Every CSS import therefore survives, and the same `{ cn }` measured 25.19 kB — a
 * number about the whole sheet, not about `cn`. The plugin below loads a stylesheet
 * as an empty module for the JavaScript checks, which restores what they have always
 * measured. The CSS is budgeted by the `styles*` checks, which point at the
 * stylesheets directly.
 */

import { readFileSync } from "node:fs";

const checks = JSON.parse(
    readFileSync(new URL("./.size-limit.checks.json", import.meta.url), "utf8"),
);

/** Resolve every stylesheet import to an empty module. */
const dropCss = {
    name: "size-limit-drop-css",
    setup(build) {
        build.onResolve({ filter: /\.css$/ }, (args) => ({
            path: args.path,
            namespace: "size-limit-empty-css",
        }));
        build.onLoad({ filter: /.*/, namespace: "size-limit-empty-css" }, () => ({
            contents: "",
            loader: "js",
        }));
    },
};

/**
 * Leave the lazy chunks — the outbox's tus client, the Pix QR encoder and the
 * permission prompt — out of
 * every JavaScript check.
 *
 * `createOfflineSync` loads `createResumableUpload` with `import()` the first time an
 * outbox attachment uploads (#726), so an engine without attachments does not carry
 * it — measured in a Vite 8 app importing only `{ createOfflineSync }`: the tus client
 * lands in its own lazy chunk (5.18 kB br) and the entry chunk grows by 1.06 kB br.
 *
 * esbuild without code splitting inlines a dynamic import instead, and to keep it
 * lazy it wraps the target **and every module it reaches** in an init function, which
 * defeats tree-shaking in them. Those modules are the core of `http/` (errors, retry,
 * CSRF, credential scope), so inlining measured +139 B on the http client slice and
 * +152 B on the tus slice itself — bytes no real bundler emits. Marked external
 * here, the tus client is budgeted where it belongs: by the resumable-upload slice,
 * which imports it statically.
 *
 * The same holds for the QR encoder `PixCheckout` reaches with `lazy()` only when
 * a charge has no `qr_code_base64` (#455). Measured in a Vite 8 app importing
 * `{ PixCheckout }` from the installed tarball, rendering a Mercado Pago charge
 * (`npx vite build` + brotli 11 per chunk): the entry chunk went from 64,071 B to
 * 62,047 B br and the encoder became its own 3,123 B br chunk — while this check,
 * inlining the import, went **up** from 6.80 to 7.07 kB. Marked external, the
 * encoder is budgeted by the `QRCode` slice, which imports it statically.
 *
 * And for the permission prompt (#967), which the hooks with a `prompt` option load on
 * the first ask. In a Vite 8 build importing only `{ useCameraStream }`, the prompt is a
 * 7,126 B br chunk beside a 2,656 B br entry; inlined here, the device capture slice
 * measured 15.2 kB instead of 7.2. The `chunk: PermissionPrompt` check budgets it.
 */
const LAZY_CHUNKS =
    /(?:http\/resumable-upload|components\/QRCode\/index|\/ask-with|\/permission-(?:capture|position))\.js$/;

const lazyChunks = {
    name: "size-limit-lazy-chunks",
    setup(build) {
        build.onResolve({ filter: LAZY_CHUNKS }, (args) =>
            args.kind === "dynamic-import" ? { path: args.path, external: true } : undefined,
        );
    },
};

/**
 * Whether a check measures stylesheets rather than JavaScript.
 *
 * @param {{ path?: string | string[] }} check - One size-limit entry.
 * @returns {boolean} True when every path it names is a stylesheet.
 */
function measuresCss(check) {
    const paths = Array.isArray(check.path) ? check.path : [check.path];
    return paths.every((path) => typeof path === "string" && path.endsWith(".css"));
}

export default checks.map((check) =>
    measuresCss(check)
        ? check
        : {
              ...check,
              modifyEsbuildConfig(config) {
                  config.plugins = [...(config.plugins ?? []), dropCss, lazyChunks];
                  return config;
              },
          },
);
