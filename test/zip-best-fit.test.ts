/**
 * `src/utils/zip-best-fit.ts` is generated from Microsoft's `WindowsBestFit`
 * tables by `scripts/gen-zip-best-fit.mjs` (#885). The tables are not
 * committed (15 files, 3.4 MB), so the byte-for-byte comparison runs only when
 * they are on disk — in `scripts/.bestfit-cache/` after one generator run, or in
 * the directory named by `ZIP_BEST_FIT_TABLES`. Without them the table is
 * pinned by value: the 8 entries the run over all 15 tables produced on
 * 06/12/2026.
 *
 * @vitest-environment node
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { BEST_FIT_PATH_LOOK_ALIKES } from "../src/utils/zip-best-fit";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TABLES = resolve(ROOT, process.env.ZIP_BEST_FIT_TABLES ?? "scripts/.bestfit-cache");
const TABLES_PRESENT = existsSync(resolve(TABLES, "bestfit1252.txt"));

describe("zip best-fit table", () => {
    it.runIf(TABLES_PRESENT)("matches what the generator derives from the pinned tables", () => {
        const run = spawnSync(
            process.execPath,
            ["scripts/gen-zip-best-fit.mjs", "--check", "--tables", TABLES],
            { cwd: ROOT, encoding: "utf8" },
        );
        expect(`${run.stdout}${run.stderr}`).not.toContain("stale");
        expect(run.status).toBe(0);
    });

    it("holds exactly the eight look-alikes the 15 published tables yield outside NFKC", () => {
        expect(BEST_FIT_PATH_LOOK_ALIKES).toEqual({
            "¥": "\\",
            "´": "/",
            "։": ":",
            "⁄": "/",
            "₩": "\\",
            "∕": "/",
            "∖": "\\",
            "∶": ":",
        });
    });

    it("leaves to NFKC every entry it omits, so the fold still reaches the ASCII character", () => {
        for (const [fullwidth, ascii] of [
            ["．", "."],
            ["／", "/"],
            ["：", ":"],
            ["＼", "\\"],
        ]) {
            expect(BEST_FIT_PATH_LOOK_ALIKES[fullwidth]).toBeUndefined();
            expect(fullwidth.normalize("NFKC")).toBe(ascii);
        }
    });
});
