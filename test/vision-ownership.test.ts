import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { declaresGenerated } from "../bin/lib/design/collect.mjs";

/**
 * Which files under `src/` say they are vendored, and which ones may say so (#791).
 *
 * `scripts/vendor-vision.mjs` stamps "@generated ... Do not hand-edit" on the files it
 * copies from `ort-vision-sdk-web`, and `tempest doctor` skips every file whose head
 * carries that banner. Until #791 the script stamped every non-test, non-`use-*` file
 * it found in `src/vision`, so the SDK's own `public.ts` (the subpath entry) and
 * `luminance.ts` (never upstream) told their next editor not to touch them, and the
 * doctor stopped judging them. The script now stamps only what it copied; these tests
 * keep the files that are this repo's from carrying the banner again by hand.
 */
const ROOT = resolve(import.meta.dirname, "..");

/**
 * Every `.ts`/`.tsx` file under a directory, recursively.
 *
 * @param dir - Absolute directory to walk.
 * @returns Absolute file paths.
 */
function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(full);
        return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
}

const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");

describe("vendored-vision banner", () => {
    it("is absent from the SDK-owned /vision entry and the capture luminance helpers", () => {
        const owned = [
            "src/vision/public.ts",
            "src/capture/luminance.ts",
            "src/capture/use-live-luminance.ts",
        ];
        expect(owned.filter((path) => declaresGenerated(read(path)))).toEqual([]);
    });

    it("still marks the vendored barrel, so the check above is not vacuous", () => {
        expect(declaresGenerated(read("src/vision/index.ts"))).toBe(true);
    });

    it("appears on no file outside src/vision", () => {
        const stamped = sourceFiles(join(ROOT, "src"))
            .map((file) => relative(ROOT, file))
            .filter((path) => !path.startsWith("src/vision/") && !path.includes("/generated/"))
            .filter((path) =>
                read(path).includes("Vendored from @mauriciobenjamin700/ort-vision-sdk-web"),
            );
        expect(stamped).toEqual([]);
    });
});
