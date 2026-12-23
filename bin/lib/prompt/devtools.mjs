// The Vite DevTools option of `create-tempest-app`: the packages it installs and
// the one line it writes in the generated `vite.config.ts`.

/** The question shown when neither `--devtools` nor `--no-devtools` was passed. */
export const DEVTOOLS_QUESTION =
    "Add Vite DevTools (dev-only dock: Vite config, plugins, bundle analysis)? (y/N) ";

/**
 * Packages Vite DevTools needs. Ported from create-vite 9.4.2's DevTools setup,
 * which leaves `@vitejs/devtools-oxc` out: that panel inspects oxlint/oxfmt, and
 * this template lints with ESLint and formats with Prettier.
 */
export const DEVTOOLS_DEV_DEPENDENCIES = {
    "@vitejs/devtools": "^0.9.2",
    "@vitejs/devtools-rolldown": "^0.9.2",
    "@vitejs/devtools-vite": "^0.9.2",
};

/**
 * Add the DevTools packages to a manifest. A range the project already declares
 * wins; `devDependencies` come back sorted, as npm writes them.
 *
 * @param {Record<string, any>} pkg - Parsed `package.json`.
 * @returns {Record<string, any>} A new manifest.
 */
export function addDevtoolsDependencies(pkg) {
    const merged = { ...DEVTOOLS_DEV_DEPENDENCIES, ...(pkg.devDependencies ?? {}) };
    return {
        ...pkg,
        devDependencies: Object.fromEntries(
            Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : 1)),
        ),
    };
}

/**
 * Turn DevTools on in the template's `vite.config.ts`.
 *
 * @param {string} source - The generated config, as shipped in the template.
 * @returns {string} The config with `devtools: true` as its first option.
 * @throws {Error} When the template no longer calls `createViteConfig({`, so a
 *   template edit fails a test instead of scaffolding an app without the dock.
 */
export function enableDevtools(source) {
    const anchor = "export default createViteConfig({\n";
    if (!source.includes(anchor)) {
        throw new Error("vite.config.ts does not call createViteConfig({ — cannot add devtools");
    }
    return source.replace(anchor, `${anchor}    devtools: true,\n`);
}
