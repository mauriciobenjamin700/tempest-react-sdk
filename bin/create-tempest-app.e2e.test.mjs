import { spawnSync } from "node:child_process";
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "create-tempest-app.mjs");

/**
 * Per-test budget for a real `create-tempest-app` run in a child process.
 *
 * Idle, each test takes ~50 ms. Under 48 busy loops on 24 cores with the file
 * at `nice -n 10` the slowest took 1.2 s, and inside a `make check` at load
 * average 107 one went past Vitest's default 5 s (#907): the child was waiting
 * for a CPU, not working. The work cannot be made independent of wall time —
 * the test *is* a process writing a template to disk — so the bound is set
 * where only starvation or a real hang reaches it.
 */
const SCAFFOLD_TEST_TIMEOUT_MS = 30_000;

/**
 * How long one CLI run may take before `spawnSync` kills it.
 *
 * Shorter than {@link SCAFFOLD_TEST_TIMEOUT_MS}, so a CLI that hangs fails the
 * assertion with its own exit status and output instead of a bare test timeout.
 */
const CLI_RUN_TIMEOUT_MS = 25_000;

vi.setConfig({ testTimeout: SCAFFOLD_TEST_TIMEOUT_MS });

let root;
let proj;
let outside;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cta-"));
    proj = join(root, "proj");
    outside = join(root, "outside");
    mkdirSync(proj);
    mkdirSync(outside);
    writeFileSync(join(proj, "package.json"), JSON.stringify({ name: "mine" }));
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

/**
 * Run `create-tempest-app .` in `proj` (merge mode) and return its output.
 *
 * @returns {{ status: number | null, stdout: string }}
 */
function scaffoldHere() {
    const result = spawnSync(process.execPath, [CLI, "."], {
        cwd: proj,
        encoding: "utf8",
        env: { ...process.env, NO_COLOR: "1" },
        timeout: CLI_RUN_TIMEOUT_MS,
    });
    return { status: result.status, stdout: result.stdout + result.stderr };
}

describe("create-tempest-app new-folder mode refuses a destination that is a symlink (#533)", () => {
    it("my-app -> ../outside is refused and nothing lands at the link target", () => {
        symlinkSync("../outside", join(proj, "my-app"));

        const result = spawnSync(process.execPath, [CLI, "my-app"], {
            cwd: proj,
            encoding: "utf8",
            env: { ...process.env, NO_COLOR: "1" },
            timeout: CLI_RUN_TIMEOUT_MS,
        });

        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/"my-app" is a symbolic link/);
        expect(readdirSync(outside)).toEqual([]);
        expect(lstatSync(join(proj, "my-app")).isSymbolicLink()).toBe(true);
    });

    it("a plain new folder name is still scaffolded", () => {
        const result = spawnSync(process.execPath, [CLI, "my-app"], {
            cwd: proj,
            encoding: "utf8",
            env: { ...process.env, NO_COLOR: "1" },
            timeout: CLI_RUN_TIMEOUT_MS,
        });

        expect(result.status).toBe(0);
        expect(existsSync(join(proj, "my-app", "src", "main.tsx"))).toBe(true);
        expect(JSON.parse(readFileSync(join(proj, "my-app", "package.json"), "utf8")).name).toBe(
            "my-app",
        );
    });
});

describe("create-tempest-app merge mode never writes through a symlink (#436)", () => {
    it("a symlinked src/ pointing outside the project is skipped, not written into", () => {
        writeFileSync(join(outside, "main.tsx"), "OUTSIDE-USER-FILE");
        symlinkSync("../outside", join(proj, "src"));

        const { status, stdout } = scaffoldHere();

        expect(status).toBe(0);
        expect(readFileSync(join(outside, "main.tsx"), "utf8")).toBe("OUTSIDE-USER-FILE");
        expect(readdirSync(outside)).toEqual(["main.tsx"]);
        expect(stdout).toMatch(/· src\b/);
        expect(lstatSync(join(proj, "src")).isSymbolicLink()).toBe(true);
    });

    it("a symlinked nested directory is skipped while its siblings are still written", () => {
        mkdirSync(join(proj, "src"));
        symlinkSync("../../outside", join(proj, "src", "pages"));

        const { status, stdout } = scaffoldHere();

        expect(status).toBe(0);
        expect(readdirSync(outside)).toEqual([]);
        expect(stdout).toMatch(/· src[/\\]pages\b/);
        expect(existsSync(join(proj, "src", "main.tsx"))).toBe(true);
    });

    it("a symlinked package.json is not merged through", () => {
        rmSync(join(proj, "package.json"));
        writeFileSync(join(outside, "package.json"), '{"name":"outside"}');
        symlinkSync("../outside/package.json", join(proj, "package.json"));

        const { status, stdout } = scaffoldHere();

        expect(status).toBe(0);
        expect(readFileSync(join(outside, "package.json"), "utf8")).toBe('{"name":"outside"}');
        expect(stdout).toMatch(/· package\.json\b/);
    });

    it("leaves the user's own _gitignore alone instead of renaming it over .gitignore", () => {
        mkdirSync(join(proj, "notes"));
        writeFileSync(join(proj, "notes", "_gitignore"), "user-underscore");
        writeFileSync(join(proj, "notes", ".gitignore"), "user-dot");

        const { status } = scaffoldHere();

        expect(status).toBe(0);
        expect(readFileSync(join(proj, "notes", "_gitignore"), "utf8")).toBe("user-underscore");
        expect(readFileSync(join(proj, "notes", ".gitignore"), "utf8")).toBe("user-dot");
        expect(existsSync(join(proj, ".gitignore"))).toBe(true);
        expect(existsSync(join(proj, "_gitignore"))).toBe(false);
    });

    it("still scaffolds the full template into a plain directory", () => {
        const { status } = scaffoldHere();

        expect(status).toBe(0);
        expect(existsSync(join(proj, "src", "main.tsx"))).toBe(true);
        expect(existsSync(join(proj, ".env.example"))).toBe(true);
        expect(JSON.parse(readFileSync(join(proj, "package.json"), "utf8")).name).toBe("mine");
    });
});

describe("create-tempest-app --devtools", () => {
    /**
     * Run the CLI in `proj` with the given arguments.
     *
     * @param {...string} args - CLI arguments.
     * @returns {{ status: number | null, output: string }}
     */
    function cli(...args) {
        const result = spawnSync(process.execPath, [CLI, ...args], {
            cwd: proj,
            encoding: "utf8",
            env: { ...process.env, NO_COLOR: "1" },
            timeout: CLI_RUN_TIMEOUT_MS,
        });
        return { status: result.status, output: result.stdout + result.stderr };
    }

    const readApp = (file) => readFileSync(join(proj, "my-app", file), "utf8");

    it.each([[["--no-pwa"]], [["--pwa"]]])("installs and switches it on with %j", (extra) => {
        const { status, output } = cli("my-app", "--devtools", ...extra);

        expect(status, output).toBe(0);
        const dev = Object.keys(JSON.parse(readApp("package.json")).devDependencies);
        expect(dev).toEqual(
            expect.arrayContaining([
                "@vitejs/devtools",
                "@vitejs/devtools-rolldown",
                "@vitejs/devtools-vite",
            ]),
        );
        expect(dev).not.toContain("@vitejs/devtools-oxc");
        expect(readApp("vite.config.ts")).toContain("createViteConfig({\n    devtools: true,\n");
    });

    it("without the flag nothing about DevTools is written", () => {
        expect(cli("my-app").status).toBe(0);
        expect(readApp("package.json")).not.toContain("devtools");
        expect(readApp("vite.config.ts")).not.toContain("devtools");
    });

    it("merge mode keeps the user's vite.config.ts and prints the line to add", () => {
        writeFileSync(join(proj, "vite.config.ts"), "export default {};\n");
        writeFileSync(
            join(proj, "package.json"),
            JSON.stringify({ name: "mine", devDependencies: { "@vitejs/devtools": "^0.8.0" } }),
        );

        const { status, output } = cli(".", "--devtools");

        expect(status, output).toBe(0);
        expect(readFileSync(join(proj, "vite.config.ts"), "utf8")).toBe("export default {};\n");
        const pkg = JSON.parse(readFileSync(join(proj, "package.json"), "utf8"));
        expect(pkg.devDependencies["@vitejs/devtools"]).toBe("^0.8.0");
        expect(output).toContain("createViteConfig({ devtools: true })");
    });

    it("a symlinked package.json is not written through, and the CLI says so", () => {
        rmSync(join(proj, "package.json"));
        writeFileSync(join(outside, "package.json"), "{}");
        symlinkSync("../outside/package.json", join(proj, "package.json"));

        const { status, output } = cli(".", "--devtools");

        expect(status, output).toBe(0);
        expect(readFileSync(join(outside, "package.json"), "utf8")).toBe("{}");
        expect(readFileSync(join(proj, "vite.config.ts"), "utf8")).not.toContain("devtools");
        expect(output).toContain("Vite DevTools was not added");
    });
});
