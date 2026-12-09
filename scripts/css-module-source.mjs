// @ts-check

/**
 * Recover the source path of an emitted `dist/**\/*.module.js`.
 *
 * The bundler opens every module it inlines with a marker comment naming the
 * source file, and that marker is the only place an emitted class-name table says
 * which `*.module.css` it came from. `split-css.mjs`, `gen-style-manifest.mjs` and
 * `link-component-css.mjs` all key on it, so they read it through this one
 * function.
 *
 * Rolldown changed the marker in 1.2.15 (rolldown#11235): `//#region src/X.css`
 * became `// src/X.css`. The three scripts matched only the old form and skipped
 * any file without it, so under the new bundler no class was attributed to any
 * component and the whole component CSS fell into `styles/core.css`
 * (17 952 B → 283 536 B). Both forms are accepted here, and a table without either
 * one is an error rather than a skip: a silent skip is what turned a renamed
 * comment into a 265 kB regression that only a size budget noticed.
 *
 * @param {string} text - Contents of an emitted `*.module.js`.
 * @param {string} file - Its path, for the error message.
 * @returns {string} The repo-relative source path, e.g. `src/components/Button/Button.module.css`.
 * @throws {Error} When the file names no `*.module.css` source.
 */
export function cssModuleSource(text, file) {
    const source = /^\/\/(?:#region)? (\S+\.module\.css)$/m.exec(text)?.[1];
    if (!source) {
        throw new Error(
            `${file} carries no "//#region <src>.module.css" or "// <src>.module.css" marker; ` +
                "the bundler's module comment changed again, update scripts/css-module-source.mjs",
        );
    }
    return source;
}
