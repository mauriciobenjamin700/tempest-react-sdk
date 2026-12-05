/**
 * The app `create-tempest-app` generates passes the lint and the formatter it
 * installs, with and without `--pwa` (#771).
 *
 * Measured on `origin/main` e5662d4 (0.101.0) before the fix, on a real
 * `npm install` of each scaffold:
 *
 * | Command                  | base          | `--pwa`                          |
 * | ------------------------ | ------------- | -------------------------------- |
 * | `npm run lint`           | 0 errors      | 4 `simple-import-sort` errors    |
 * | `npx prettier --check .` | 12 files fail | 18 files fail                    |
 *
 * The four lint errors were the PWA overlay's own imports (`src/main.tsx`,
 * `src/pages/Dashboard.tsx`, `src/pwa.tsx`, `vite.sw.config.ts`): the repo's
 * ESLint ignores `template-pwa/`, so nothing ever sorted them. The formatter
 * failures were the scaffold's `.prettierrc.json` declaring `tabWidth: 2` over
 * template files written with 4 spaces, the repo's own indentation. The config
 * now says 4 (with the repo's 2-space override for `*.md`/`*.json`), and the two
 * files that still overflowed `printWidth` were reformatted.
 *
 * The check runs the repo's own `eslint` and `prettier` against the generated
 * folder, through a `node_modules` symlink to this repo's: the template's lint
 * toolchain is the repo's (same `@eslint/js`, `typescript-eslint`, plugins),
 * and a real install per run would cost minutes of network for the same answer.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");
const CLI = join(ROOT, "bin", "create-tempest-app.mjs");
const ESLINT = join(ROOT, "node_modules", "eslint", "bin", "eslint.js");
const PRETTIER = join(ROOT, "node_modules", "prettier", "bin", "prettier.cjs");

const workdirs: string[] = [];

afterAll(() => {
    for (const dir of workdirs) rmSync(dir, { recursive: true, force: true });
});

/**
 * Scaffold a fresh app into a temporary folder and link this repo's
 * `node_modules` into it, so the generated `eslint.config.js` resolves its
 * plugins the way an installed app would.
 *
 * @param flag - `--pwa` or `--no-pwa`, passed to the CLI as-is.
 * @returns The absolute path of the generated app.
 */
function scaffold(flag: "--pwa" | "--no-pwa"): string {
    const root = mkdtempSync(join(tmpdir(), "tempest-scaffold-lint-"));
    workdirs.push(root);
    const run = spawnSync(process.execPath, [CLI, "app", flag], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, NO_COLOR: "1" },
    });
    expect(run.status, run.stderr).toBe(0);
    const app = join(root, "app");
    symlinkSync(join(ROOT, "node_modules"), join(app, "node_modules"), "dir");
    return app;
}

/**
 * Run a Node CLI inside the generated app and return its exit code and output.
 *
 * @param app - Folder of the generated app, used as the working directory.
 * @param args - Script path followed by its arguments.
 * @returns The exit status and the combined stdout/stderr.
 */
function runIn(app: string, args: string[]): { status: number | null; output: string } {
    const run = spawnSync(process.execPath, args, { cwd: app, encoding: "utf8" });
    return { status: run.status, output: run.stdout + run.stderr };
}

describe.each(["--no-pwa", "--pwa"] as const)("scaffold %s passes its own tools (#771)", (flag) => {
    const app = scaffold(flag);

    it("`npm run lint` reports no error and no warning", () => {
        const lint = runIn(app, [ESLINT, ".", "--max-warnings", "0"]);
        expect(lint.status, lint.output).toBe(0);
    }, 60_000);

    it("`prettier --check .` finds every file already formatted", () => {
        const format = runIn(app, [PRETTIER, "--check", "."]);
        expect(format.status, format.output).toBe(0);
    }, 60_000);
});
