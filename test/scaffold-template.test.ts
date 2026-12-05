/**
 * Guards that keep the scaffold template and the gallery in step with the SDK's
 * required peer dependencies.
 *
 * A **required** peer is one the consuming app must install itself — the SDK
 * declares it but does not ship it. Every one of those is a package the app
 * would otherwise be missing at runtime, and for the context-carrying ones
 * (`react`, `react-dom`, `react-router`) the failure is loud but late: an
 * `ERR_MODULE_NOT_FOUND` at import, or a `<Router>` context that is not there.
 *
 * Two consumers live in this repo and must therefore list them:
 *
 * - `template/` — what `create-tempest-app` copies into a new project. A peer
 *   missing here ships a scaffold that breaks on first run.
 * - `examples/gallery/` — the Vite app the e2e suite drives against `file:../..`.
 *
 * This is the check that would have caught `react-router` moving from a direct
 * dependency to a peer: the manifest changed, and nothing else pointed at the
 * three other places that had to change with it.
 *
 * The template's `tempest-react-sdk` entry gets the opposite treatment — see the
 * final case for why it must stay absent.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");

/**
 * Read a `package.json` from a path relative to the repository root.
 *
 * @param relativePath - Directory holding the manifest, e.g. `"template"`.
 * @returns The parsed manifest.
 */
function manifest(relativePath: string): Record<string, Record<string, string>> {
    return JSON.parse(readFileSync(join(ROOT, relativePath, "package.json"), "utf8"));
}

const sdk = manifest(".");

/**
 * Peers the consuming app must install, i.e. every entry in `peerDependencies`
 * that `peerDependenciesMeta` does not mark optional. Optional peers belong to a
 * single subpath (`recharts` → `/charts`, `@tiptap/*` → `/editor`) and
 * only the apps using that subpath pay for them.
 */
const REQUIRED_PEERS = Object.keys(sdk.peerDependencies ?? {}).filter(
    (name) =>
        !(sdk.peerDependenciesMeta as unknown as Record<string, { optional?: boolean }>)?.[name]
            ?.optional,
);

describe("scaffold template", () => {
    it("declares every required peer the SDK expects the app to bring", () => {
        expect(REQUIRED_PEERS.length).toBeGreaterThan(0);

        const missing = REQUIRED_PEERS.filter((name) => !manifest("template").dependencies?.[name]);

        expect(
            missing,
            `template/package.json is missing required peers: ${missing.join(", ")}. ` +
                "A scaffolded app would not install them.",
        ).toEqual([]);
    });

    it("does not pin tempest-react-sdk, which the CLI stamps at scaffold time", () => {
        const deps = manifest("template").dependencies ?? {};

        expect(
            deps["tempest-react-sdk"],
            "create-tempest-app overwrites this key with the live SDK version on every " +
                "write path, so a literal range here is a dead value that only goes stale.",
        ).toBeUndefined();
    });
});

describe("gallery example", () => {
    it("declares every required peer so the e2e build resolves them", () => {
        const deps = manifest("examples/gallery").dependencies ?? {};
        const missing = REQUIRED_PEERS.filter((name) => !deps[name]);

        expect(
            missing,
            `examples/gallery/package.json is missing required peers: ${missing.join(", ")}.`,
        ).toEqual([]);
    });
});

describe("scaffold Content-Security-Policy", () => {
    it.each(["template", "template-pwa"])(
        "%s enforces a CSP from its first dev run, so a missing origin fails on the developer's machine",
        (dir) => {
            const config = readFileSync(join(ROOT, dir, "vite.config.ts"), "utf8");

            expect(
                config,
                `${dir}/vite.config.ts must wire tempestCsp(): without it the scaffold ships no ` +
                    "policy, and the first one the app writes by hand is usually build-only.",
            ).toMatch(/plugins:\s*\[[\s\S]*tempestCsp\(\)[\s\S]*\]/);
        },
    );
});

describe("scaffold route guard (#738)", () => {
    it("reads the auth store through a hook, so a logout redirects the open protected screen", () => {
        const routes = readFileSync(join(ROOT, "template", "src", "routes.tsx"), "utf8");

        expect(
            routes,
            "template/src/routes.tsx must not read the store with getState() inside a guard: " +
                "it does not subscribe, and after logout the protected screen stays up until " +
                "the next navigation (src/router/guard-reactivity.test.tsx shows both cases).",
        ).not.toMatch(/guard:[^,]*getState\(\)/);
        expect(routes).toMatch(
            /guard: function use\w+\(\) \{\s*return useAuth\.use\.isAuthenticated\(\);/,
        );
    });
});

/**
 * #788: `auth-flow` and `app-from-scratch` wrote the guard as
 * `guard: () => useAuth.use.isAuthenticated()`. The issue said it passed the lint
 * because `rules-of-hooks` does not see a hook inside an anonymous arrow; the
 * measurement says otherwise. On a 0.101.0 scaffold, `npx eslint` over five
 * shapes of the same guard:
 *
 * - `() => useAuth.use.isAuthenticated()` — passes;
 * - `() => useSession()` — **error**, "called in function \"guard\"";
 * - plain `function readStore()` reading the store — passes;
 * - plain `function readHook()` calling `useSession()` — **error**;
 * - `function useSignedIn() { … }` reading the store — passes.
 *
 * The arrow is seen fine; what the rule does not see is the store selector, whose
 * callee is `isAuthenticated`, not a `use…` name. So the recipes were lint-clean
 * by accident, and the first recognizable hook added to such a guard fails. Every
 * guard in the docs that calls a `use…` function is now a named `use…` function
 * expression, as in the template.
 */
describe("docs route guards that call a hook are named use… functions (#788)", () => {
    it("no documentation example writes the guard as an arrow calling a hook", () => {
        const offenders: string[] = [];
        const walk = (dir: string): void => {
            for (const entry of readdirSync(dir, { withFileTypes: true })) {
                const path = join(dir, entry.name);
                if (entry.isDirectory()) {
                    if (entry.name !== "internal") walk(path);
                } else if (entry.name.endsWith(".md")) {
                    readFileSync(path, "utf8")
                        .split("\n")
                        .forEach((line, index) => {
                            if (line.includes("❌")) return;
                            if (
                                /guard:\s*(async\s*)?\([^)]*\)\s*=>.*\buse[A-Z]\w*(\.use\.\w+)?\(/.test(
                                    line,
                                )
                            ) {
                                offenders.push(`${path.slice(ROOT.length + 1)}:${index + 1}`);
                            }
                        });
                }
            }
        };
        walk(join(ROOT, "docs"));

        expect(
            offenders,
            "write the guard as `guard: function useSignedIn() { … }`: an arrow calling a " +
                "hook fails rules-of-hooks as soon as the hook is one ESLint recognizes",
        ).toEqual([]);
    });
});

describe("scaffold session teardown (#531)", () => {
    const shell = readFileSync(join(ROOT, "template-pwa", "src", "pwa.tsx"), "utf8");

    it("template-pwa clears the service worker's session data whenever the signed-in account goes away", () => {
        expect(
            shell,
            "template-pwa/src/pwa.tsx must watch the auth store and call clearSessionData(): " +
                "the runtime caches and the background-sync queue otherwise survive logout " +
                "into the next account's session.",
        ).toMatch(/useAuth\.subscribe\(/);
        expect(shell).toMatch(/clearSessionData\(\)/);
    });

    it("template-pwa releases the browser's push subscription on the same teardown", () => {
        expect(
            shell,
            "a push subscription left behind keeps delivering the previous account's " +
                "notifications to whoever uses the device next.",
        ).toMatch(/subscription\?\.unsubscribe\(\)/);
    });
});

/**
 * GHSA-g3hv-75wg-m249: `minimatch >=7.0.0 <11.0.1` (globparts amplification).
 * `@typescript-eslint/typescript-estree@8.72.2` declared `minimatch ^10.2.2`, so
 * every fresh scaffold opened with 7 moderate `npm audit` findings, and the
 * `npm audit fix --force` npm suggested *downgraded* `typescript-eslint`. From
 * 0.86.0 to 0.90.0 the template forced the patched range on that one subtree with
 * a scoped `overrides` entry (and the root `package.json` did the same for this
 * repo's own tree).
 *
 * `typescript-eslint` 8.73.0 is the first stable release whose
 * `typescript-estree` declares `minimatch ^11.0.1` (8.72.2 declares `^10.2.2`;
 * checked with `npm view @typescript-eslint/typescript-estree@<v>
 * dependencies.minimatch` on 20/11/2026). So the fix moved from the override to
 * the template's **floor**: `^8.73.0` cannot resolve to a vulnerable estree, and
 * an override left behind would be a pin nobody re-reads that outlives its
 * reason. This block used to assert the override was present and to fail the
 * day upstream shipped the range; it now asserts the opposite, and the
 * `scripts/smoke-scaffold-audit.sh` run in `make check` stays the end-to-end
 * proof that the resolved scaffold is clean.
 */
const FIRST_PATCHED_TYPESCRIPT_ESLINT = [8, 73, 0] as const;

describe("scaffold npm audit (GHSA-g3hv-75wg-m249)", () => {
    const template = manifest("template") as Record<string, unknown>;
    const overrides = template.overrides as Record<string, Record<string, string>> | undefined;

    it("needs no minimatch override in the template or in this repo", () => {
        const root = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
            overrides?: Record<string, unknown>;
        };
        expect(
            overrides?.["@typescript-eslint/typescript-estree"],
            "the template's typescript-eslint floor already resolves the patched minimatch",
        ).toBeUndefined();
        expect(root.overrides?.["@typescript-eslint/typescript-estree"]).toBeUndefined();
    });

    it("pins the template's typescript-eslint floor at or above the first patched release", () => {
        const range = (template.devDependencies as Record<string, string>)["typescript-eslint"];
        const floor = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range)?.slice(1).map(Number);

        expect(floor, `unexpected typescript-eslint range "${range}"`).toBeDefined();
        const [major, minor, patch] = floor as number[];
        const [okMajor, okMinor, okPatch] = FIRST_PATCHED_TYPESCRIPT_ESLINT;
        expect(
            major === okMajor && (minor > okMinor || (minor === okMinor && patch >= okPatch)),
            `typescript-eslint ${range} can resolve an estree that declares minimatch <11.0.1`,
        ).toBe(true);
    });

    it("installs a typescript-estree that declares the patched minimatch itself", () => {
        const estree = JSON.parse(
            readFileSync(
                join(
                    ROOT,
                    "node_modules",
                    "@typescript-eslint",
                    "typescript-estree",
                    "package.json",
                ),
                "utf8",
            ),
        ) as { version: string; dependencies: Record<string, string> };
        const major = Number(/\d+/.exec(estree.dependencies.minimatch)?.[0]);

        expect(
            major,
            `@typescript-eslint/typescript-estree@${estree.version} declares minimatch ` +
                `${estree.dependencies.minimatch}`,
        ).toBeGreaterThanOrEqual(11);
    });

    it("merge mode carries the template's overrides into an existing package.json", () => {
        const dir = mkdtempSync(join(tmpdir(), "tempest-merge-"));
        try {
            writeFileSync(
                join(dir, "package.json"),
                JSON.stringify({
                    name: "existing-app",
                    version: "1.2.3",
                    overrides: { "some-pkg": "1.0.0" },
                }),
            );
            const run = spawnSync(
                process.execPath,
                [join(ROOT, "bin", "create-tempest-app.mjs"), "."],
                { cwd: dir, encoding: "utf8" },
            );
            expect(run.status, run.stderr).toBe(0);

            const merged = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
            expect(merged.name).toBe("existing-app");
            expect(merged.overrides).toEqual({ ...overrides, "some-pkg": "1.0.0" });
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

/**
 * #747: the docs import `zod`, `@tanstack/react-query` and `react-hook-form`
 * straight from the app, and the template did not declare them. Under npm and
 * yarn the import resolved anyway, through the copy the SDK hoists to the app's
 * root `node_modules`; under pnpm, which only exposes what the app declares, a
 * fresh scaffold failed `tsc` with `TS2307: Cannot find module` on all four
 * packages below (measured on 22/11/2026 with `npx pnpm@9 install` over a
 * scaffold of the 0.92.0 tarball).
 *
 * The template declares them with **the SDK's own range**, so every manager
 * resolves one copy: `@tanstack/react-query` and `react-hook-form` carry React
 * context, and a second copy splits provider and consumer.
 *
 * `lucide-react` used to be the one deliberate exception, left to the SDK as
 * `docs/icons.md` prescribed for npm/yarn. #787 reverted that: the recipes import
 * it straight from app code (`admin-crud`, `live-trip`, `field-app-offline`,
 * `example-management-app`), and a pnpm scaffold of 0.101.0 failed `tsc` with
 * `TS2307: Cannot find module 'lucide-react'` on such a file (measured on
 * 05/12/2026 with `npx pnpm@9 install`). Declared with the SDK's range, the same
 * scaffold type-checks and `pnpm why lucide-react` shows one copy, 1.88.0, shared
 * by the app and the SDK. The range test below keeps it in step, which is what
 * the old exception was protecting.
 */

/**
 * SDK dependencies that some documentation page imports directly, i.e. that an
 * app following the docs imports from its own code.
 *
 * @returns Package names, sorted.
 */
function dependenciesImportedByTheDocs(): string[] {
    const sdkDeps = Object.keys(sdk.dependencies ?? {});
    const found = new Set<string>();
    const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== "internal") walk(path);
            } else if (entry.name.endsWith(".md")) {
                const text = readFileSync(path, "utf8");
                for (const name of sdkDeps) {
                    if (text.includes(`from "${name}"`)) found.add(name);
                }
            }
        }
    };
    walk(join(ROOT, "docs"));
    return [...found].sort();
}

describe("scaffold declares what the docs import (#747)", () => {
    const declared = manifest("template").dependencies ?? {};

    it("declares every SDK dependency the docs import from app code", () => {
        const imported = dependenciesImportedByTheDocs();
        expect(imported).toEqual(
            expect.arrayContaining([
                "@tanstack/react-query",
                "lucide-react",
                "react-hook-form",
                "zod",
            ]),
        );

        const missing = imported.filter((name) => declared[name] === undefined);
        expect(
            missing,
            `template/package.json does not declare ${missing.join(", ")}, which the docs ` +
                "import directly: a pnpm scaffold cannot resolve them.",
        ).toEqual([]);
    });

    it("declares them with the SDK's own range, so a single copy installs", () => {
        const drifted = Object.keys(sdk.dependencies ?? {})
            .filter((name) => declared[name] !== undefined)
            .filter((name) => declared[name] !== sdk.dependencies[name])
            .map((name) => `${name}: template ${declared[name]} vs SDK ${sdk.dependencies[name]}`);

        expect(drifted, drifted.join("\n")).toEqual([]);
    });

    it("declares lucide-react on the SDK's range, so a pnpm app can import it (#787)", () => {
        expect(
            declared["lucide-react"],
            "this used to assert the opposite (docs/icons.md left lucide to the SDK); the " +
                "recipes import lucide-react from app code, and an undeclared import fails " +
                "tsc under pnpm. The SDK's exact range keeps one copy under every manager.",
        ).toBe(sdk.dependencies["lucide-react"]);
    });

    it("merge mode lets the template's devDependencies win and lists each replaced range (#786)", () => {
        const dir = mkdtempSync(join(tmpdir(), "tempest-merge-devdeps-"));
        try {
            writeFileSync(
                join(dir, "package.json"),
                JSON.stringify({
                    name: "existing-app",
                    devDependencies: { eslint: "^9.0.0", typescript: "^5.4.0", vitest: "^3.0.0" },
                }),
            );
            const run = spawnSync(
                process.execPath,
                [join(ROOT, "bin", "create-tempest-app.mjs"), "."],
                { cwd: dir, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
            );
            expect(run.status, run.stderr).toBe(0);

            const tplDev = manifest("template").devDependencies;
            const merged = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
            expect(merged.devDependencies.eslint).toBe(tplDev.eslint);
            expect(merged.devDependencies.typescript).toBe(tplDev.typescript);
            expect(merged.devDependencies.vitest).toBe("^3.0.0");

            expect(run.stdout).toContain("Replaced 2 devDependency range(s)");
            expect(run.stdout).toContain(`eslint: ^9.0.0 → ${tplDev.eslint}`);
            expect(run.stdout).toContain(`typescript: ^5.4.0 → ${tplDev.typescript}`);
            expect(run.stdout).not.toContain("vitest:");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("merge mode stays quiet when no devDependency range was replaced", () => {
        const dir = mkdtempSync(join(tmpdir(), "tempest-merge-devdeps-"));
        try {
            writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "existing-app" }));
            const run = spawnSync(
                process.execPath,
                [join(ROOT, "bin", "create-tempest-app.mjs"), "."],
                { cwd: dir, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
            );
            expect(run.status, run.stderr).toBe(0);
            expect(run.stdout).not.toContain("Replaced");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("merge mode keeps a dependency the project already declares", () => {
        const dir = mkdtempSync(join(tmpdir(), "tempest-merge-deps-"));
        try {
            writeFileSync(
                join(dir, "package.json"),
                JSON.stringify({ name: "existing-app", dependencies: { zod: "^3.23.0" } }),
            );
            const run = spawnSync(
                process.execPath,
                [join(ROOT, "bin", "create-tempest-app.mjs"), "."],
                { cwd: dir, encoding: "utf8" },
            );
            expect(run.status, run.stderr).toBe(0);

            const merged = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
            expect(
                merged.dependencies.zod,
                "the merge used to let the template win, which rewrote a project's zod 3 " +
                    "to zod 4 without a word, against what docs/scaffold.md promises",
            ).toBe("^3.23.0");
            expect(merged.dependencies["@tanstack/react-query"]).toBe(
                sdk.dependencies["@tanstack/react-query"],
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

/**
 * The scaffold's stylesheet: `styles/auto.css` cut by `tempestStyles()`, with the
 * global reset. `styles.css` ships every component's CSS — 33.3 kB brotli of
 * first-load CSS on the generated app with `Button`, `Card`, `Badge` and `Input`,
 * against 4.2 kB cut, with computed styles identical in light and dark. The
 * global reset is what keeps them identical: the plugin's default (`"scoped"`)
 * leaves `html`/`body` unstyled, and the scaffold's pages are plain elements.
 */
describe("scaffold stylesheet", () => {
    for (const template of ["template", "template-pwa"]) {
        it(`${template} imports styles/auto.css, not the whole sheet`, () => {
            const entry = readFileSync(join(ROOT, template, "src", "main.tsx"), "utf8");
            expect(entry).toContain('import "tempest-react-sdk/styles/auto.css";');
            expect(entry).not.toContain("tempest-react-sdk/styles.css");
        });

        it(`${template} cuts it with tempestStyles() and the global reset`, () => {
            const config = readFileSync(join(ROOT, template, "vite.config.ts"), "utf8");
            expect(config).toContain('tempestStyles({ reset: "global" })');
        });
    }
});
