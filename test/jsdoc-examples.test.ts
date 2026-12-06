/**
 * Guard that compiles the `@example` blocks of the JSDoc in `src/` (#874).
 *
 * Those blocks are public documentation twice over: the editor shows them on
 * hover, and they ship inside the published `.d.ts`. `docs-guard.test.ts`
 * compiles the examples of the site; nothing compiled these.
 *
 * A JSDoc example is written in the scope of the symbol it documents, so it
 * almost never carries an `import` — the import is not the line between program
 * and fragment here, as it is on the site. Each block instead gets, appended at
 * its end so diagnostic lines stay put, an `import` of every name it uses that
 * the SDK or `react` exports: first the subpath its file ships in, then the
 * root, then the other subpaths, then `react`. A name an earlier example of the
 * same file declared is linked to it (`linkPageBlocks`), as on the site. What is
 * left undeclared — the reader's `api`, `toast`, `setProgress` — stays in the
 * fragment filter.
 *
 * Program or fragment is decided by the parser: a block that does not parse as
 * a module (a `catch` clause shown alone, a value shown as `{ "/api": … }`) is a
 * fragment by construction, and is counted, not compiled. Every block that
 * parses has to compile.
 *
 * `src/vision/` is out: it is vendored, and its docs are the upstream's.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import {
    BLOCKS_DIR,
    COMPILE_TIMEOUT,
    ENTRIES,
    ROOT,
    SDK_SRC,
    blockDiagnostics,
    createBlockProgram,
    identifiersOf,
    isFragmentDiagnostic,
    linkPageBlocks,
    scopeOf,
    type BlockDiagnostic,
    type DocBlock,
} from "./example-compiler";

/** Where the vendored tree lives; its JSDoc is not this repo's to fix. */
const VENDORED = join(SDK_SRC, "vision");

/**
 * Every `.ts`/`.tsx` source file of the SDK whose JSDoc ships: tests, ambient
 * declarations and the vendored tree are left out.
 *
 * @param dir - The folder to walk.
 * @param out - Where the absolute paths are collected.
 * @returns The source files, in walk order.
 */
function listSources(dir: string = SDK_SRC, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (full !== VENDORED) listSources(full, out);
        } else if (/\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

/** One `@example` as cut out of its comment. */
interface Example {
    code: string;
    firstLine: number;
    prose: number;
}

/**
 * The `@example` blocks of one source file, with the source line each starts on.
 *
 * The comment's `*` gutter is stripped, the block runs until the next tag, and a
 * fenced block inside it (```ts) contributes only its fenced lines. A tag with
 * nothing below it uses the rest of its own line as the code (the
 * `@example { "/api": "…" }` of a property).
 *
 * Prose left after a fenced example's closing fence is counted in `prose`: the
 * editor renders everything up to the next tag as part of the example, so that
 * paragraph reads as the example's output instead of as the description.
 *
 * @param text - The file's source.
 * @returns Each example's code, the 1-based line of its first line, and how many
 *   non-blank lines sit outside its fence.
 */
function examplesOf(text: string): Example[] {
    const found: Example[] = [];
    for (const comment of text.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
        const startLine = text.slice(0, comment.index).split("\n").length;
        const lines = comment[0]
            .replace(/^\/\*\*/, "")
            .replace(/\*\/$/, "")
            .split("\n")
            .map((line, at) => ({
                text: line.replace(/^\s*\* ?/, "").replace(/^\s*\*$/, ""),
                line: startLine + at,
            }));

        for (let at = 0; at < lines.length; at += 1) {
            const tag = /^@example\b(.*)$/.exec(lines[at].text);
            if (!tag) continue;
            const tagLine = lines[at].line;
            const body: { text: string; line: number }[] = [];
            for (at += 1; at < lines.length && !/^@\w/.test(lines[at].text); at += 1) {
                body.push(lines[at]);
            }
            at -= 1;

            let code = body;
            let prose = 0;
            if (body.some((line) => line.text.trimStart().startsWith("```"))) {
                code = [];
                let inside = false;
                for (const line of body) {
                    if (line.text.trimStart().startsWith("```")) inside = !inside;
                    else if (inside) code.push(line);
                    else if (line.text.trim() !== "") prose += 1;
                }
            }
            while (code.length > 0 && code[0].text.trim() === "") code = code.slice(1);
            while (code.length > 0 && code[code.length - 1].text.trim() === "") {
                code = code.slice(0, -1);
            }
            if (code.length === 0 && tag[1].trim() !== "") {
                code = [{ text: tag[1].trim(), line: tagLine }];
            }
            if (code.length === 0) continue;
            found.push({
                code: code.map((line) => line.text).join("\n"),
                firstLine: code[0].line,
                prose,
            });
        }
    }
    return found;
}

/**
 * The subpath a source file ships in: the one whose entry folder contains it,
 * the root otherwise.
 *
 * @param file - Absolute path of the source file.
 * @returns The `ENTRIES` key.
 */
function subpathOf(file: string): string {
    let best = ".";
    let bestLength = 0;
    for (const [subpath, entry] of Object.entries(ENTRIES)) {
        if (subpath === ".") continue;
        const folder = `${dirname(join(ROOT, entry))}/`;
        if (file.startsWith(folder) && folder.length > bestLength) {
            best = subpath === "/icons/virtual" ? "/icons" : subpath;
            bestLength = folder.length;
        }
    }
    return best;
}

/**
 * The module specifier a reader writes for an `ENTRIES` key.
 *
 * @param subpath - `"."` or `"/charts"`-like.
 * @returns `tempest-react-sdk` or `tempest-react-sdk/charts`-like.
 */
function specifierOf(subpath: string): string {
    return subpath === "." ? "tempest-react-sdk" : `tempest-react-sdk${subpath}`;
}

/**
 * Every name each SDK subpath and `react` export, read through the checker so
 * `export *` chains and type-only exports are included.
 *
 * @returns The names per module specifier, and the program to reuse.
 */
function readExports(): { names: Map<string, Set<string>>; program: ts.Program } {
    const probe: DocBlock = {
        page: "exports-probe",
        index: 1,
        fileName: join(BLOCKS_DIR, "jsdoc__exports_probe.tsx"),
        code: 'import * as React from "react";\nexport { React };\n',
    };
    const entries = Object.entries(ENTRIES).filter(([subpath]) => subpath !== "/vision");
    const program = createBlockProgram(
        [probe],
        entries.map(([, file]) => join(ROOT, file)),
    );
    const checker = program.getTypeChecker();
    const names = new Map<string, Set<string>>();
    const moduleNames = (file: ts.SourceFile | undefined): Set<string> => {
        const symbol = file && checker.getSymbolAtLocation(file);
        return new Set(symbol ? checker.getExportsOfModule(symbol).map((item) => item.name) : []);
    };
    for (const [subpath, file] of entries) {
        names.set(specifierOf(subpath), moduleNames(program.getSourceFile(join(ROOT, file))));
    }
    const probeFile = program.getSourceFile(probe.fileName)!;
    const reactImport = probeFile.statements.find(ts.isImportDeclaration)!;
    const reactModule = checker.getSymbolAtLocation(reactImport.moduleSpecifier);
    names.set(
        "react",
        new Set(
            reactModule ? checker.getExportsOfModule(reactModule).map((item) => item.name) : [],
        ),
    );
    return { names, program };
}

/**
 * Append to each block an `import` of every SDK or `react` name it uses and
 * does not declare, so it compiles in the scope its symbol is documented in.
 *
 * @param blocks - The blocks, already linked to the earlier examples of their file.
 * @param subpaths - The subpath each block's file ships in, by block.
 * @param exportsBySpecifier - What each module exports.
 * @returns The blocks with the imports appended.
 */
function withSdkImports(
    blocks: DocBlock[],
    subpaths: Map<DocBlock["fileName"], string>,
    exportsBySpecifier: Map<string, Set<string>>,
): DocBlock[] {
    return blocks.map((block) => {
        const own = specifierOf(subpaths.get(block.fileName) ?? ".");
        const order = [
            own,
            ...[...exportsBySpecifier.keys()].filter(
                (specifier) => specifier !== own && specifier !== "react",
            ),
            "react",
        ];
        const declared = scopeOf(block.code).declared;
        const pending = [...identifiersOf(block.code)].filter((name) => !declared.has(name));
        let code = block.code;
        for (const specifier of order) {
            const exported = exportsBySpecifier.get(specifier) ?? new Set<string>();
            const take = pending.filter((name) => exported.has(name));
            if (take.length === 0) continue;
            for (const name of take) pending.splice(pending.indexOf(name), 1);
            code += `\nimport { ${take.join(", ")} } from ${JSON.stringify(specifier)};\n`;
        }
        return { ...block, code };
    });
}

/**
 * Whether a block parses as a TSX module.
 *
 * @param code - The block's source.
 * @returns True when the parser reports nothing.
 */
function parses(code: string): boolean {
    const result = ts.transpileModule(code, {
        fileName: "example.tsx",
        reportDiagnostics: true,
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext },
    });
    return (result.diagnostics ?? []).length === 0;
}

/**
 * The block as a module the parser accepts, or `undefined` when it is a fragment.
 *
 * The common shape of a component example is setup statements followed by
 * sibling elements (`<Spinner />` then `<Spinner size="lg" />`), which is what a
 * reader pastes into a component's return, not a module. When the block does
 * not parse as written, the run of lines from the first unindented `<` to the
 * end is wrapped in a fragment, on the same lines so locations stay put.
 *
 * @param code - The example as written.
 * @returns The code to compile, or `undefined` when neither form parses.
 */
function asModule(code: string): string | undefined {
    if (parses(code)) return code;
    const lines = code.split("\n");
    const first = lines.findIndex((line) => line.startsWith("<"));
    if (first < 0) return undefined;
    lines[first] = `export const example = (<>${lines[first]}`;
    lines[lines.length - 1] = `${lines[lines.length - 1]}</>);`;
    const wrapped = lines.join("\n");
    return parses(wrapped) ? wrapped : undefined;
}

/** An example by source location. */
interface Fragment {
    page: string;
    firstLine: number;
}

/** The examples of a set of sources, split into the ones that compile and the rest. */
interface Collected {
    blocks: DocBlock[];
    fragments: Fragment[];
    withProse: Fragment[];
    total: number;
}

/**
 * Every `@example` of the given sources, split into the blocks that compile and
 * the fragments.
 *
 * @param sources - Absolute path and text of each source file.
 * @param exportsBySpecifier - What each module exports.
 * @returns The compilable blocks, in file order, linked and with their SDK
 *   imports; the fragments; the fenced examples with prose after the fence; and
 *   the number of examples seen.
 */
function collectExamples(
    sources: readonly { file: string; text: string }[],
    exportsBySpecifier: Map<string, Set<string>>,
): Collected {
    const blocks: DocBlock[] = [];
    const fragments: Fragment[] = [];
    const withProse: Fragment[] = [];
    const subpaths = new Map<string, string>();
    let total = 0;
    for (const { file, text } of sources) {
        const page = relative(ROOT, file);
        examplesOf(text).forEach(({ code, firstLine, prose }, at) => {
            total += 1;
            if (prose > 0) withProse.push({ page, firstLine });
            const module = asModule(code);
            if (module === undefined) {
                fragments.push({ page, firstLine });
                return;
            }
            const fileName = join(
                BLOCKS_DIR,
                `jsdoc__${page.replace(/[/.]/g, "_")}__${at + 1}.tsx`,
            );
            subpaths.set(fileName, subpathOf(file));
            blocks.push({ page, index: at + 1, fileName, code: module, firstLine });
        });
    }
    return {
        blocks: withSdkImports(linkPageBlocks(blocks), subpaths, exportsBySpecifier),
        fragments,
        withProse,
        total,
    };
}

/**
 * The examples that do not parse as a module, each with the reason it stays a
 * fragment. Both document a single property, and the value is what the reader
 * copies into an object literal they already have.
 *
 * Measured with `npx vitest run test/jsdoc-examples.test.ts` on 06/12/2026: of
 * 472 examples in 331 files, 26 did not parse as written; wrapping sibling JSX in
 * a fragment (`asModule`) brought it to 11, and completing nine of those (a
 * `catch` without its `try`, `{...}` and `...` placeholders, an unclosed
 * `<div>`, prose left inside the example) to these two. The test asserts the list
 * exactly, so a new fragment fails, and converting one fails until it leaves the
 * list: it only shrinks.
 */
const KNOWN_FRAGMENTS: readonly { page: string; reason: string }[] = [
    {
        page: "src/vite/create-vite-config.ts",
        reason: 'the value of the `proxy` option, `{ "/api": "http://127.0.0.1:8000" }`',
    },
    {
        page: "src/webrtc/mesh-types.ts",
        reason: "the `setLocalDescription` property of the mesh options, shown alone",
    },
];

/**
 * The real files the guard reads.
 *
 * @returns Path and text of every source file with shipped JSDoc, in path order.
 */
function readSources(): { file: string; text: string }[] {
    return listSources()
        .sort()
        .map((file) => ({ file, text: readFileSync(file, "utf8") }));
}

/**
 * Compile collected blocks and keep what indicates a broken example.
 *
 * @param blocks - The blocks to compile.
 * @param oldProgram - The program that read the exports, reused.
 * @returns One `src/file.ts:line (example n): TSnnnn message` line per failure.
 */
function failuresOf(blocks: DocBlock[], oldProgram: ts.Program): string[] {
    return blockDiagnostics(createBlockProgram(blocks, [], oldProgram), blocks)
        .filter((item: BlockDiagnostic) => !isFragmentDiagnostic(item))
        .map((item) => `${item.location}: TS${item.code} ${item.message}`);
}

describe("jsdoc @example blocks", () => {
    const { names, program: exportsProgram } = readExports();
    const { blocks, fragments, withProse, total } = collectExamples(readSources(), names);

    /**
     * A floor, not a count: it fails when a refactor of the extraction silently
     * stops collecting examples, which would turn the compile test green by
     * having nothing to check.
     */
    it("collects the examples of src/", () => {
        expect(total).toBeGreaterThan(450);
        expect(blocks.length).toBeGreaterThan(450);
    });

    it("every example that parses compiles against the SDK", { timeout: COMPILE_TIMEOUT }, () => {
        expect(failuresOf(blocks, exportsProgram)).toEqual([]);
    });

    it("the fragments are exactly the known ones", () => {
        expect(fragments.map((fragment) => fragment.page)).toEqual(
            KNOWN_FRAGMENTS.map((fragment) => fragment.page),
        );
    });

    /**
     * Four fenced examples carried, after the closing fence, the paragraph that
     * explained the function: the editor's hover rendered it under the example
     * heading, as if it were part of the example. The description goes before
     * `@example`.
     */
    it("a fenced example has nothing after its fence", () => {
        expect(withProse).toEqual([]);
    });

    describe("probes", () => {
        const probe = (lines: string[]): string[] =>
            failuresOf(
                collectExamples(
                    [{ file: join(SDK_SRC, "components", "probe.tsx"), text: lines.join("\n") }],
                    names,
                ).blocks,
                exportsProgram,
            );

        it(
            "a prop the documented component does not take fails, on its source line",
            { timeout: COMPILE_TIMEOUT },
            () => {
                const failures = probe([
                    "/**",
                    " * Probe.",
                    " *",
                    " * @example",
                    ' * <Spinner size="huge" />',
                    " */",
                ]);
                expect(failures).toHaveLength(1);
                expect(failures[0]).toMatch(
                    /^src\/components\/probe\.tsx:5 \(example 1\): TS2322 /,
                );
            },
        );

        it(
            "a name an earlier example of the file declared is checked, not any",
            { timeout: COMPILE_TIMEOUT },
            () => {
                const failures = probe([
                    "/**",
                    " * @example",
                    ' * const api = createApiClient({ baseURL: "/api" });',
                    " */",
                    "/**",
                    " * @example",
                    ' * await api.fetchEverything("/orders");',
                    " */",
                ]);
                expect(failures).toHaveLength(1);
                expect(failures[0]).toMatch(
                    /probe\.tsx:7 \(example 2\): TS2339 .*'fetchEverything'/,
                );
            },
        );

        it(
            "a name only the reader's app declares stays a fragment",
            { timeout: COMPILE_TIMEOUT },
            () => {
                expect(
                    probe(["/**", " * @example", ' * toast(describeApiError(error, "x"));', " */"]),
                ).toEqual([]);
            },
        );
    });
});
