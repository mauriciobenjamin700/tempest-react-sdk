import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { tempestStyles } from "./tempest-styles";

/**
 * The plugin as Vite drives it: `configResolved`, `buildStart`, then `load` of the
 * virtual entry, against a project root with a fake installed SDK.
 *
 * The scan runs once, at `buildStart`. In a build that is the whole life of the
 * plugin; under `vite dev` it is not — the developer keeps importing components
 * into a server that started with fewer, and a token block narrowed at start
 * leaves the new component reading properties nobody declared. The scaffold
 * imports `auto.css` by default, so this is every new app's dev loop.
 */

interface DrivenPlugin {
    configResolved(config: { root: string; command: "build" | "serve" }): void;
    buildStart(): Promise<void>;
    load(id: string): string | null;
    resolveId(id: string): string | null;
}

const roots: string[] = [];

afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/**
 * Write `files` under a fresh temporary root.
 *
 * @param files - Relative path to contents.
 * @returns The root directory.
 */
function project(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), "tempest-styles-"));
    roots.push(root);
    for (const [path, contents] of Object.entries(files)) {
        const full = join(root, path);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(full, contents);
    }
    return root;
}

const STYLES = "node_modules/tempest-react-sdk/dist/styles";

const SDK: Record<string, string> = {
    [`${STYLES}/manifest.json`]: JSON.stringify({
        core: "core.css",
        components: { Button: ["Button.css"], Badge: ["Badge.css"] },
    }),
    [`${STYLES}/tokens.css`]: ":root{--tempest-primary:#06f;--tempest-success-soft:#e6f7ee;}",
    [`${STYLES}/scoped.css`]: ":where([class*=tempest_]){box-sizing:border-box}",
    [`${STYLES}/Button.css`]: ".b{color:var(--tempest-primary)}",
    [`${STYLES}/Badge.css`]: ".g{background:var(--tempest-success-soft)}",
    "src/main.tsx": 'import { Button } from "tempest-react-sdk";\nexport const a = Button;',
};

/**
 * Start the plugin on `root` the way Vite would for `command`.
 *
 * @param root - Project root.
 * @param command - `"build"` or `"serve"`.
 * @returns The started plugin and the resolved virtual id.
 */
async function start(root: string, command: "build" | "serve") {
    const plugin = tempestStyles() as unknown as DrivenPlugin;
    plugin.configResolved({ root, command });
    await plugin.buildStart();
    const id = plugin.resolveId("tempest-react-sdk/styles/auto.css");
    if (id === null) throw new Error("auto.css did not resolve");
    return { plugin, id };
}

describe("tempestStyles under vite build", () => {
    it("narrows the token block to what the scanned components read", async () => {
        const { plugin, id } = await start(project(SDK), "build");
        const css = plugin.load(id) ?? "";
        expect(css).toContain("--tempest-primary");
        expect(css).not.toContain("--tempest-success-soft");
        expect(css).not.toContain("tokens.css");
    });
});

describe("tempestStyles under vite dev", () => {
    it("serves the whole token sheet, so a component imported after start keeps its tokens", async () => {
        const root = project(SDK);
        const { plugin, id } = await start(root, "serve");
        writeFileSync(
            join(root, "src/late.tsx"),
            'import { Badge } from "tempest-react-sdk";\nexport const b = Badge;',
        );
        const css = plugin.load(id) ?? "";
        expect(css).toContain("tokens.css");
    });
});
