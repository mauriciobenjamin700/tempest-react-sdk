import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";

import type { Plugin } from "vite";

import type { TempestVitePlugin } from "./tempest-pwa-manifest";

/** Options for {@link tempestModelAssets}. */
export interface TempestModelAssetsOptions {
    /**
     * npm package that ships the model in a `model/` folder, e.g.
     * `"tempest-whisper-base"`. Resolved from the app's root, so it is the
     * app's own dependency.
     */
    from: string;
    /**
     * Public path the model is served under, the value to hand to
     * `loadWhisper({ baseUrl })`. Default `/models/<from>/` with a leading
     * `tempest-` dropped: `tempest-whisper-base` → `/models/whisper-base/`.
     * Relative to the Vite `base`.
     */
    path?: string;
}

const CONTENT_TYPES: Record<string, string> = {
    json: "application/json",
    onnx: "application/octet-stream",
    txt: "text/plain",
};

/**
 * Root folder of an installed package.
 *
 * Resolves `<name>/package.json` from the app's root, so the copy served is
 * the one the app installed, not one nested under this SDK.
 *
 * @param root The Vite project root.
 * @param name The package name.
 * @returns The package folder.
 * @throws Error naming the package when it is not installed.
 */
function packageDir(root: string, name: string): string {
    try {
        return dirname(createRequire(join(root, "package.json")).resolve(`${name}/package.json`));
    } catch (error) {
        throw new Error(
            `tempestModelAssets: ${name} is not installed in this app. npm install ${name}.`,
            {
                cause: error,
            },
        );
    }
}

/**
 * Every file under a folder, as `/`-separated paths relative to it.
 *
 * @param dir Folder to walk.
 * @returns Relative paths, sorted.
 */
function listFiles(dir: string): string[] {
    const out: string[] = [];
    const walk = (current: string): void => {
        for (const entry of readdirSync(current)) {
            const full = join(current, entry);
            if (statSync(full).isDirectory()) walk(full);
            else out.push(relative(dir, full).split(sep).join("/"));
        }
    };
    walk(dir);
    return out.sort();
}

/**
 * Serve a model shipped as an npm package from the app's own origin, in
 * `vite dev` and in the build.
 *
 * The `/speech` models are tens of megabytes and used to be copied into
 * `public/models/` by hand or fetched from Hugging Face by a build script —
 * which made every image build depend on a third host being up. A model
 * package (`tempest-whisper-base`) carries the files, pinned and hashed, in a
 * `model/` folder; the app installs it like any dependency and this plugin
 * serves `<base><path><file>` from it with a dev middleware and emits the same
 * files into the build output. The build then needs only the npm registry it
 * already uses.
 *
 * The files are not added to the PWA precache: an app that runs a model only
 * for some users should not make every install download it.
 *
 * @param options The package and the public path.
 * @returns The Vite plugin.
 *
 * @example
 * ```ts
 * import { defineConfig } from "vite";
 * import { tempestModelAssets, tempestOrtAssets } from "tempest-react-sdk/vite";
 *
 * export default defineConfig({
 *     plugins: [tempestOrtAssets(), tempestModelAssets({ from: "tempest-whisper-base" })],
 * });
 * ```
 */
export function tempestModelAssets(options: TempestModelAssetsOptions): TempestVitePlugin {
    const fallback = `/models/${options.from.replace(/^@[^/]+\//, "").replace(/^tempest-/, "")}/`;
    const path = `/${(options.path ?? fallback).replace(/^\/+|\/+$/g, "")}/`;
    let modelDir = "";
    let files: string[] = [];
    let base = "/";

    const plugin: Plugin = {
        name: `tempest-model-assets:${options.from}`,
        configResolved(config) {
            base = config.base.endsWith("/") ? config.base : `${config.base}/`;
            modelDir = join(packageDir(config.root, options.from), "model");
            files = existsSync(modelDir) ? listFiles(modelDir) : [];
            if (files.length === 0) {
                throw new Error(
                    `tempestModelAssets: ${options.from} has no files in ${modelDir}. ` +
                        "A model package ships its files in a model/ folder.",
                );
            }
        },
        configureServer(server) {
            const prefix = `${base.replace(/\/$/, "")}${path}`;
            server.middlewares.use((request, response, next) => {
                const url = (request.url ?? "").split("?")[0] ?? "";
                if (!url.startsWith(prefix)) return next();
                const name = decodeURIComponent(url.slice(prefix.length));
                if (!files.includes(name)) return next();
                response.setHeader(
                    "content-type",
                    CONTENT_TYPES[name.split(".").pop() ?? ""] ?? "application/octet-stream",
                );
                response.end(readFileSync(join(modelDir, name)));
            });
        },
        generateBundle() {
            for (const file of files) {
                this.emitFile({
                    type: "asset",
                    fileName: `${path.slice(1)}${file}`,
                    source: readFileSync(join(modelDir, file)),
                });
            }
        },
    };
    return plugin as TempestVitePlugin;
}
