/**
 * Guard: every component folder is named in the catalog index, in both languages.
 *
 * `docs/components.md` is where a reader goes to ask "is there a component for
 * X?". Before this guard, 11 components were missing from it
 * (`SectionHeader`, `BarList`, `PerfHud`, `ShareButton`, `ShareActions`,
 * `PostInstallPrompt`, `NotificationCenter`, `AudioPlayer`, `AudioRecorder`,
 * `VideoPlayer`, `BarcodeScanner`), and with `SectionHeader` absent the catalog
 * read as if headers were covered only by `Navbar`/`AppBar` (#852). Every one of
 * them had its own documentation page, so `public-surface.test.ts`, which checks
 * that an export is documented somewhere, passed the whole time. This checks the
 * index itself.
 *
 * A name counts as listed when it appears as a whole word, so `Form\*` covers
 * `Form` and `Radio/RadioGroup` covers both.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");

/** Every folder under `src/components/`, one per component. */
const COMPONENTS: readonly string[] = readdirSync(join(ROOT, "src", "components"), {
    withFileTypes: true,
})
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

/**
 * The component folders a catalog page never names.
 *
 * @param page - Path of the catalog page, relative to `docs/`.
 * @returns The missing names, sorted.
 */
function missingFrom(page: string): string[] {
    const text = readFileSync(join(ROOT, "docs", page), "utf8");
    return COMPONENTS.filter((name) => !new RegExp(`\\b${name}\\b`).test(text));
}

describe("the components catalog lists every component", () => {
    it("finds the component folders it is guarding", () => {
        expect(COMPONENTS.length).toBeGreaterThan(100);
    });

    it.each(["components.md", "components.en.md"])("docs/%s names every folder", (page) => {
        expect(missingFrom(page)).toEqual([]);
    });
});
