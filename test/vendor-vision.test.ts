/**
 * The provenance header `npm run vendor:vision` stamps on `src/vision/index.ts` (#963).
 *
 * The script read the version from upstream's `package.json` and nothing else, so a
 * checkout of upstream's `main` between releases was stamped as the last release.
 * #963 is that case: the typed errors and literal names are merged upstream after
 * `web-v0.14.0` and not released, and vendoring them stamped `ort-vision-sdk-web@0.14.0`
 * on code that 0.14.0 does not contain. Off the release tag the header now names the
 * commit, as `git describe` spells it.
 *
 * @vitest-environment node
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { header, unreleasedRevision } from "../scripts/vendor-vision.mjs";

const created: string[] = [];

/**
 * A fresh empty directory, removed after the test.
 *
 * @returns Its absolute path.
 */
function scratch(): string {
    const dir = mkdtempSync(join(tmpdir(), "vendor-vision-"));
    created.push(dir);
    return dir;
}

/**
 * Run git in `cwd` with a fixed identity, so the test needs no global config.
 *
 * @param cwd - Repository directory.
 * @param args - Git arguments.
 * @returns Trimmed standard output.
 */
function git(cwd: string, ...args: string[]): string {
    return execFileSync(
        "git",
        ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args],
        { cwd, encoding: "utf8" },
    ).trim();
}

/**
 * A repository with one commit tagged `web-v0.14.0`.
 *
 * @returns Its absolute path.
 */
function releasedCheckout(): string {
    const dir = scratch();
    git(dir, "init", "-q");
    writeFileSync(join(dir, "a.ts"), "export const a = 1;\n");
    git(dir, "add", ".");
    git(dir, "commit", "-q", "-m", "release");
    git(dir, "tag", "web-v0.14.0");
    return dir;
}

afterEach(() => {
    for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("vendor-vision provenance", () => {
    it("is the bare version on the release tag", () => {
        expect(unreleasedRevision(releasedCheckout(), "0.14.0")).toBeNull();
    });

    it("names the commit when upstream main is past the tag", () => {
        const dir = releasedCheckout();
        writeFileSync(join(dir, "b.ts"), "export const b = 2;\n");
        git(dir, "add", ".");
        git(dir, "commit", "-q", "-m", "fix");
        const sha = git(dir, "rev-parse", "--short", "HEAD");

        expect(unreleasedRevision(dir, "0.14.0")).toBe(`web-v0.14.0-1-g${sha}`);
    });

    it("marks uncommitted upstream edits", () => {
        const dir = releasedCheckout();
        writeFileSync(join(dir, "a.ts"), "export const a = 3;\n");

        expect(unreleasedRevision(dir, "0.14.0")).toBe("web-v0.14.0-dirty");
    });

    it("falls back to the version outside a git checkout", () => {
        expect(unreleasedRevision(scratch(), "0.14.0")).toBeNull();
    });

    it("keeps the released header byte-for-byte and names the revision otherwise", () => {
        expect(header("0.14.0", null)).toContain(
            "Vendored from `@mauriciobenjamin700/ort-vision-sdk-web@0.14.0` (MIT, same\n * author)",
        );

        const unreleased = header("0.14.0", "web-v0.14.0-5-g1cd8e9c");
        expect(unreleased).toContain("`web-v0.14.0-5-g1cd8e9c`");
        expect(unreleased).toContain("not released after 0.14.0");
        expect(unreleased).not.toContain("ort-vision-sdk-web@0.14.0");
    });
});
