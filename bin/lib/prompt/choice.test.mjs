import { describe, expect, it, vi } from "vitest";

import { isYes, resolveChoice } from "./choice.mjs";
import { DEVTOOLS_QUESTION } from "./devtools.mjs";
import { PWA_QUESTION } from "./pwa.mjs";

/**
 * Build an `ask` stub that answers `answer` and records the question.
 *
 * @param {string} answer - What the fake user types.
 * @returns {import("vitest").Mock<(question: string) => Promise<string>>}
 */
function asker(answer) {
    return vi.fn(async () => answer);
}

describe.each([
    ["pwa", PWA_QUESTION],
    ["devtools", DEVTOOLS_QUESTION],
])("resolveChoice — %s", (name, question) => {
    it("--<name> wins without asking", async () => {
        const ask = asker("n");
        await expect(
            resolveChoice({
                name,
                question,
                flags: new Set([`--${name}`]),
                interactive: true,
                ask,
            }),
        ).resolves.toBe(true);
        expect(ask).not.toHaveBeenCalled();
    });

    it("--no-<name> wins without asking", async () => {
        const ask = asker("y");
        await expect(
            resolveChoice({
                name,
                question,
                flags: new Set([`--no-${name}`]),
                interactive: true,
                ask,
            }),
        ).resolves.toBe(false);
        expect(ask).not.toHaveBeenCalled();
    });

    it("refuses both flags together", async () => {
        await expect(
            resolveChoice({
                name,
                question,
                flags: new Set([`--${name}`, `--no-${name}`]),
                interactive: true,
                ask: asker(""),
            }),
        ).rejects.toThrow(/mutually exclusive/);
    });

    it("asks on an interactive terminal when no flag was given", async () => {
        const ask = asker("y");
        await expect(
            resolveChoice({ name, question, flags: new Set(), interactive: true, ask }),
        ).resolves.toBe(true);
        expect(ask).toHaveBeenCalledWith(question);
    });

    it("an empty answer keeps the base template", async () => {
        await expect(
            resolveChoice({ name, question, flags: new Set(), interactive: true, ask: asker("") }),
        ).resolves.toBe(false);
    });

    it("never asks outside a terminal, so scripts and CI do not block", async () => {
        const ask = asker("y");
        await expect(
            resolveChoice({ name, question, flags: new Set(), interactive: false, ask }),
        ).resolves.toBe(false);
        expect(ask).not.toHaveBeenCalled();
    });
});

describe("isYes", () => {
    it.each(["y", "Y", "yes", " YES ", "s", "sim"])("%j is yes", (answer) => {
        expect(isYes(answer)).toBe(true);
    });

    it.each(["", "n", "no", "nao", "yep", "y es"])("%j is no", (answer) => {
        expect(isYes(answer)).toBe(false);
    });
});
