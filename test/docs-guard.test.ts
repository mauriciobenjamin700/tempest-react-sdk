/**
 * Guards that keep the documentation honest about the code it documents.
 *
 * Three checks, all cheap enough for the gating suite:
 *
 * 1. **Every page exists in both languages** (`<page>.md` + `<page>.en.md`) and
 *    is reachable from the `nav`. A missing mirror silently falls back to the
 *    other language on the built site, and a page outside the nav is a page
 *    nobody finds.
 * 2. **Every documented example compiles.** Each fenced `tsx`/`ts` block that
 *    carries an `import` is handed to the TypeScript compiler with the SDK's
 *    subpaths mapped to `src/`. This is what catches the defects `mkdocs build`
 *    cannot see: an import of a symbol that was renamed or never shipped, a
 *    prop the component does not accept, an option key that does not exist on
 *    the options interface. Every one of those was found in the docs the first
 *    time this ran.
 *
 *    The `import` is the line between a program and a fragment, which is why it
 *    is the filter: a block importing anything — the SDK, `react`, `vite` — is
 *    something a reader saves to a file and runs. A block without one is an
 *    excerpt in the middle of the prose or a type shown for reading, and
 *    compiling those reports only the names the surrounding page established.
 *
 *    A block that uses a name an earlier block of the same page declared — the
 *    `store` created one section up, or imported from `./store` — is linked to
 *    that block (`linkPageBlocks`), so calls on it are checked against the SDK
 *    instead of against `any` (#769).
 * 3. Both run over the PT pages only. The EN mirrors carry the same code
 *    blocks, and checking them twice doubles the runtime to re-prove the same
 *    thing — the parity check above is what keeps the mirror in step.
 *
 * The compiler machinery (entries, fragment filter, page linking, the in-memory
 * `CompilerHost`) lives in `example-compiler.ts`, shared with the guard over the
 * JSDoc `@example` blocks of `src/`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
    BLOCKS_DIR,
    COMPILE_TIMEOUT,
    ENTRIES,
    ROOT,
    compileBlocks,
    linkPageBlocks,
    type DocBlock,
} from "./example-compiler";

const DOCS = join(ROOT, "docs");

/**
 * Pages of the published site.
 *
 * `docs/internal/` is skipped: those are the rules for people working on the SDK,
 * not documentation for a consumer. `mkdocs.yml` excludes the same folder from
 * the build, so requiring an `.en.md` mirror and a `nav` entry for them would be
 * a guard about pages nobody publishes.
 */
function listMarkdown(dir: string = DOCS, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === "internal") continue;
            listMarkdown(full, out);
        } else if (entry.name.endsWith(".md")) out.push(relative(DOCS, full));
    }
    return out;
}

const allPages = listMarkdown().sort();
const ptPages = allPages.filter((page) => !page.endsWith(".en.md"));

describe("docs structure", () => {
    it("every PT page has its EN mirror, and vice versa", () => {
        const missingEn = ptPages.filter(
            (page) => !allPages.includes(page.replace(/\.md$/, ".en.md")),
        );
        const missingPt = allPages
            .filter((page) => page.endsWith(".en.md"))
            .filter((page) => !allPages.includes(page.replace(/\.en\.md$/, ".md")));

        expect({ missingEn, missingPt }).toEqual({ missingEn: [], missingPt: [] });
    });

    /**
     * The internal rules stay out of the published site.
     *
     * They are the repo's own conventions, not documentation for a consumer, and
     * the two halves have to agree: `mkdocs.yml` excludes the folder, and the
     * collectors above skip it. Without this test, dropping either half fails
     * quietly — one way publishes pages nobody wrote for readers, the other way
     * demands an `.en.md` mirror for pages that have no URL.
     */
    it("keeps docs/internal out of the site, and out of these guards", () => {
        const mkdocs = readFileSync(join(ROOT, "mkdocs.yml"), "utf8");
        expect(mkdocs).toMatch(/exclude_docs:[\s\S]*internal\//);
        expect(existsSync(join(DOCS, "internal", "README.md"))).toBe(true);
        expect(allPages.filter((page) => page.startsWith("internal"))).toEqual([]);
    });

    it("every page is reachable from the nav, and every nav entry exists", () => {
        const mkdocs = readFileSync(join(ROOT, "mkdocs.yml"), "utf8");
        const navBlock = mkdocs.slice(mkdocs.indexOf("\nnav:"));
        const navPages = [...navBlock.matchAll(/([A-Za-z0-9._/-]+\.md)\s*$/gm)].map((m) => m[1]);

        const orphanPages = ptPages.filter((page) => !navPages.includes(page));
        const danglingNav = navPages.filter((page) => !existsSync(join(DOCS, page)));

        expect({ orphanPages, danglingNav }).toEqual({ orphanPages: [], danglingNav: [] });
    });
});

/**
 * Every fenced TS/TSX block, across the PT pages, that carries an `import`.
 *
 * The import is what separates a program from a fragment. A block importing
 * anything — the SDK, `react`, `vite`, `zod` — is something a reader saves to a
 * file and runs, so it has to compile. A block without one is the three-line
 * excerpt in the middle of the prose, or a type shown for reading; compiling
 * those would only ever report the names the surrounding page established, which
 * is noise dressed as a finding.
 */
function collectBlocks(): DocBlock[] {
    const fence = /```(tsx|ts|typescript)\n([\s\S]*?)```/g;
    const blocks: DocBlock[] = [];

    for (const page of ptPages) {
        const text = readFileSync(join(DOCS, page), "utf8");
        let index = 0;
        for (const match of text.matchAll(fence)) {
            index += 1;
            const code = match[2];
            if (!/^\s*import\s/m.test(code)) continue;
            blocks.push({
                page,
                index,
                code,
                fileName: join(BLOCKS_DIR, `${page.replace(/[/.]/g, "_")}__${index}.tsx`),
            });
        }
    }
    return linkPageBlocks(blocks);
}

describe("docs example entries", () => {
    it("map every typed subpath the package exports to its source", () => {
        const manifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
            exports: Record<string, string | { types?: string }>;
        };
        const typed = Object.entries(manifest.exports)
            .filter(([, target]) => typeof target === "object" && target.types)
            .map(([subpath]) => subpath.replace(/^\./, "") || ".");
        expect(typed.filter((subpath) => !(subpath in ENTRIES))).toEqual([]);
    });
});

describe("docs examples", () => {
    const blocks = collectBlocks();

    /**
     * A floor, not a count: it fails when a refactor silently stops collecting
     * examples — a broken fence regex would otherwise turn this whole suite
     * green by having nothing to check.
     */
    it("collects the runnable examples across the documentation", () => {
        expect(blocks.length).toBeGreaterThan(400);
    });

    it("every example compiles against the SDK", { timeout: COMPILE_TIMEOUT }, () => {
        expect(compileBlocks(blocks)).toEqual([]);
    });

    /**
     * #691: `SyncStatusBadge.tsx` takes the type of its `sync` prop from
     * `@/offline`. Before the guard resolved the SDK's `@/` alias, that import
     * failed silently inside the harness, the prop typed as `any`, and an example
     * passing a number compiled — as did the real error in
     * `components/feedback.md`. The precondition is asserted first, so the test
     * cannot pass by the import moving to a relative path.
     */
    it(
        "a type an SDK file imports through @/ is checked, not widened to any",
        { timeout: COMPILE_TIMEOUT },
        () => {
            const source = readFileSync(
                join(ROOT, "src/components/SyncStatusBadge/SyncStatusBadge.tsx"),
                "utf8",
            );
            expect(source).toMatch(
                /import type \{[^}]*\bSyncStatusSource\b[^}]*\} from "@\/offline"/,
            );

            const failures = compileBlocks([
                {
                    page: "alias-probe.md",
                    index: 1,
                    fileName: join(BLOCKS_DIR, "alias_probe__1.tsx"),
                    code: [
                        'import { SyncStatusBadge } from "tempest-react-sdk";',
                        "",
                        "export const probe = <SyncStatusBadge sync={42} />;",
                    ].join("\n"),
                },
            ]);

            expect(failures).toHaveLength(1);
            expect(failures[0]).toMatch(/^alias-probe\.md \(block 1, line 3\): TS2322 /);
        },
    );

    /**
     * #769: the store is created in one section and used in the next. Compiled
     * alone, the second block saw `store` as an undeclared name, the fragment
     * filter dropped it, and `store.save(...)` — a method `OfflineStore` never had —
     * compiled. Both shapes a page uses are probed: the name used bare, and the
     * name imported from the reader's own module (`./store`).
     */
    describe("a name an earlier block of the page declared is checked, not left as any", () => {
        const PRODUCER = [
            'import { createOfflineStore } from "tempest-react-sdk";',
            "",
            "interface Visit { id: string; done: boolean }",
            "",
            "const store = createOfflineStore<Visit>({",
            '    databaseName: "Visits",',
            "    version: 1,",
            '    tableName: "visits",',
            '    indexes: "id",',
            "});",
        ].join("\n");

        const probe = (page: string, consumer: string): string[] =>
            compileBlocks(
                linkPageBlocks(
                    [PRODUCER, consumer].map((code, at) => ({
                        page,
                        index: at + 1,
                        fileName: join(BLOCKS_DIR, `${page.replace(/\./g, "_")}__${at + 1}.tsx`),
                        code,
                    })),
                ),
            );

        it("used bare", { timeout: COMPILE_TIMEOUT }, () => {
            const failures = probe(
                "chain-probe.md",
                [
                    'import { useEffect } from "react";',
                    "",
                    'useEffect(() => void store.save({ id: "1", done: true }), []);',
                ].join("\n"),
            );
            expect(failures).toHaveLength(1);
            expect(failures[0]).toMatch(/^chain-probe\.md \(block 2, line 3\): TS2339 .*'save'/);
        });

        it("imported from the reader's module", { timeout: COMPILE_TIMEOUT }, () => {
            const failures = probe(
                "chain-import-probe.md",
                [
                    'import { store } from "./store";',
                    "",
                    'export const saved = store.save({ id: "1", done: true });',
                ].join("\n"),
            );
            expect(failures).toHaveLength(1);
            expect(failures[0]).toMatch(
                /^chain-import-probe\.md \(block 2, line 3\): TS2339 .*'save'/,
            );
        });

        it("still compiles a correct call", { timeout: COMPILE_TIMEOUT }, () => {
            expect(
                probe(
                    "chain-ok-probe.md",
                    'import { store } from "@/visits/store";\n\nexport const saved = store.put({ id: "1", done: true });',
                ),
            ).toEqual([]);
        });
    });
});

/**
 * Gallery captures the documentation points at.
 *
 * The screenshots are versioned rather than built, because the requirement is
 * that the same image renders on the MkDocs site *and* in the `.md` as GitHub
 * renders it — a build artifact satisfies only the first. Versioned files rot in
 * their own way, which is what these three checks are for: an image referenced
 * but absent, an image present but referenced by nobody, and a gallery section
 * that never got captured.
 */
describe("docs gallery captures", () => {
    const SHOTS = join(DOCS, "assets", "gallery");

    /** Every image path referenced from any documentation page, page-relative. */
    function referencedImages(): { page: string; target: string }[] {
        const found: { page: string; target: string }[] = [];
        for (const page of allPages) {
            const text = readFileSync(join(DOCS, page), "utf8");
            for (const match of text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
                if (/^https?:/.test(match[1])) continue;
                found.push({ page, target: match[1] });
            }
        }
        return found;
    }

    it("every image the docs reference exists on disk", () => {
        const missing = referencedImages().filter(
            ({ page, target }) => !existsSync(resolve(join(DOCS, page), "..", target)),
        );
        expect(missing).toEqual([]);
    });

    it("every capture is referenced by at least one page", () => {
        const referenced = new Set(referencedImages().map(({ target }) => target.split("/").pop()));
        const orphans = readdirSync(SHOTS)
            .filter((file) => file.endsWith(".webp"))
            .filter((file) => !referenced.has(file));
        expect(orphans).toEqual([]);
    });

    it("every gallery section has a capture", () => {
        const registry = readFileSync(
            join(ROOT, "examples", "gallery", "src", "sections", "registry.tsx"),
            "utf8",
        );
        const body = registry.slice(registry.indexOf("export const SECTIONS"));
        const ids = [...body.matchAll(/id:\s*"([^"]+)",\s*label:/g)].map((match) => match[1]);
        const uncaptured = ids.filter((id) => !existsSync(join(SHOTS, `${id}.webp`)));
        expect({ sections: ids.length, uncaptured }).toEqual({
            sections: ids.length,
            uncaptured: [],
        });
    });

    it("the generated gallery blocks are up to date", () => {
        const result = spawnSync(
            process.execPath,
            [join(ROOT, "scripts", "docs-gallery.mjs"), "--check"],
            {
                encoding: "utf8",
            },
        );
        expect(`${result.stdout}${result.stderr}`.trim().split("\n").at(-1)).toContain(
            "0 page(s) stale",
        );
        expect(result.status).toBe(0);
    });
});
