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
 * The blocks are compiled from memory through a custom `CompilerHost`: they get
 * paths inside the repository so Node module resolution finds `react` and the
 * SDK's own dependencies, but nothing is ever written to disk.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");
const DOCS = join(ROOT, "docs");

/**
 * Subpath → entry module, mirroring the `exports` map in `package.json`. The
 * vision entry is `public.ts` (the vendored `index.ts` plus this SDK's own
 * camera hooks), which is what the published subpath resolves to.
 *
 * A subpath missing here is not reported as missing: with `dist/` built it
 * resolves to the package's own `.d.ts`, and without it the import is a
 * "cannot find module" the fragment filter drops, so every name from it is
 * `any`. `/speech` and `/neural` were missing, and the release smokes, which
 * run the suite before the build, checked none of their examples — and
 * reported a false error the `any` produced.
 */
const ENTRIES: Record<string, string> = {
    ".": "src/index.ts",
    "/testing": "src/testing/index.ts",
    "/vite": "src/vite/index.ts",
    "/sw": "src/sw/index.ts",
    "/charts": "src/charts/index.ts",
    "/editor": "src/editor/index.ts",
    "/vision": "src/vision/public.ts",
    "/br": "src/br/index.ts",
    "/icons": "src/icons/index.ts",
    "/icons/virtual": "src/icons/virtual.ts",
    "/imaging": "src/imaging/index.ts",
    "/tabular": "src/tabular/index.ts",
    "/speech": "src/speech/index.ts",
    "/neural": "src/neural/index.ts",
};

/**
 * Diagnostics a deliberately partial example is expected to raise, and which
 * therefore say nothing about the SDK.
 *
 * A doc block is a slice of an app, not a whole one: it imports from
 * `@/lib/api`, uses a `user` defined three sections up, and renders inside a
 * component the page described earlier. Those raise "cannot find module" /
 * "cannot find name" and the parse errors that follow from them. Anything else
 * — a wrong prop, a renamed export, an option key that does not exist — is a
 * defect in the page and fails this suite.
 */
const FRAGMENT_CODES: ReadonlySet<number> = new Set([
    2307, 2304, 2300, 2395, 2440, 2503, 2552, 2593, 2657, 2695, 1108, 1109, 7006, 7031, 18004,
    18046,
]);

/**
 * Diagnostics caused by ambient types an app has and this harness does not:
 * `vite/client` (`import.meta.env`) and the service-worker lib
 * (`ExtendableEvent.waitUntil`). Matched on message because the same codes
 * carry real defects in other situations.
 */
const AMBIENT_PATTERNS: readonly RegExp[] = [/ImportMeta/, /waitUntil/];

/**
 * Time the single compile of every documented example may take.
 *
 * One TypeScript program over 400+ blocks takes ~36 s on an idle machine.
 * `make check` runs on the developer's machine since the CI stopped testing
 * (#521), alongside other work, and the 120 s it had failed it by timeout with
 * correct docs: 129.5 s, 158 s and 282 s measured on 2026-11-01/02 with other
 * suites running. The ceiling only has to separate "slow" from "hung".
 */
const COMPILE_TIMEOUT = 600_000;

/** CSS side-effect imports (`tempest-react-sdk/styles.css`), which carry no types. */
const CSS_IMPORT_CODE = 2882;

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

interface DocBlock {
    page: string;
    index: number;
    fileName: string;
    code: string;
}

/** The SDK's own source tree, the only place where `@/` means `src/`. */
const SDK_SRC = join(ROOT, "src");

/**
 * Where the blocks live while compiled. The folder is never created: the host
 * answers for it, because TypeScript skips a directory it believes absent and a
 * block importing an earlier one would not resolve.
 */
const BLOCKS_DIR = join(ROOT, ".docs-blocks");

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

/** The names a block declares at its top level, and the ones it already exports. */
interface BlockScope {
    declared: Set<string>;
    exported: Set<string>;
}

/**
 * Every binding name a declaration introduces, destructuring included.
 *
 * @param name - The name node of a variable declaration or binding element.
 * @param out - Where the names are collected.
 */
function collectBindingNames(name: ts.BindingName, out: Set<string>): void {
    if (ts.isIdentifier(name)) {
        out.add(name.text);
        return;
    }
    for (const element of name.elements) {
        if (!ts.isOmittedExpression(element)) collectBindingNames(element.name, out);
    }
}

/**
 * Read what a block declares and exports at its top level.
 *
 * Imports count as declarations: a later block that uses `toast` after an earlier
 * one imported it gets the same binding, typed by the module it came from.
 *
 * @param code - The block's source.
 * @returns Its top-level declared and exported names.
 */
function scopeOf(code: string): BlockScope {
    const file = ts.createSourceFile("scope.tsx", code, ts.ScriptTarget.ESNext, true);
    const declared = new Set<string>();
    const exported = new Set<string>();
    for (const statement of file.statements) {
        const names = new Set<string>();
        if (ts.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) {
                collectBindingNames(declaration.name, names);
            }
        } else if (
            (ts.isFunctionDeclaration(statement) ||
                ts.isClassDeclaration(statement) ||
                ts.isInterfaceDeclaration(statement) ||
                ts.isTypeAliasDeclaration(statement) ||
                ts.isEnumDeclaration(statement)) &&
            statement.name
        ) {
            names.add(statement.name.text);
        } else if (ts.isImportDeclaration(statement) && statement.importClause) {
            const clause = statement.importClause;
            if (clause.name) names.add(clause.name.text);
            const bindings = clause.namedBindings;
            if (bindings && ts.isNamespaceImport(bindings)) names.add(bindings.name.text);
            if (bindings && ts.isNamedImports(bindings)) {
                for (const element of bindings.elements) names.add(element.name.text);
            }
        } else if (
            ts.isExportDeclaration(statement) &&
            statement.exportClause &&
            ts.isNamedExports(statement.exportClause)
        ) {
            for (const element of statement.exportClause.elements) {
                exported.add(element.name.text);
            }
        }
        for (const name of names) declared.add(name);
        const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
        if (modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
            for (const name of names) exported.add(name);
        }
    }
    return { declared, exported };
}

/**
 * Every identifier a block mentions, as a superset of the names it reads.
 *
 * Property names and object keys are included too: the over-match only ever
 * imports a binding the block then does not use, which compiles unchanged.
 *
 * @param code - The block's source.
 * @returns The identifier texts found anywhere in it.
 */
function identifiersOf(code: string): Set<string> {
    const file = ts.createSourceFile("ids.tsx", code, ts.ScriptTarget.ESNext, true);
    const found = new Set<string>();
    const visit = (node: ts.Node): void => {
        if (ts.isIdentifier(node)) found.add(node.text);
        node.forEachChild(visit);
    };
    visit(file);
    return found;
}

/**
 * Whether a module specifier points into the reader's own app.
 *
 * Relative paths and the `@/` alias never resolve inside this harness: the
 * modules they name were shown earlier on the page, not shipped anywhere.
 *
 * @param specifier - The specifier as written in the import.
 * @returns True for `./x`, `../x` and `@/x` that are not stylesheets.
 */
function isLocalModule(specifier: string): boolean {
    return /^(\.{1,2}\/|@\/)/.test(specifier) && !specifier.endsWith(".css");
}

/**
 * Give each block the names an earlier block of the same page declared (#769).
 *
 * A page builds one app across its sections: the store is created in one block
 * and used in the next. Compiled one by one, the later block saw `store` as an
 * undeclared name (TS2304/TS2552) or as an import from `./store` that does not
 * resolve (TS2307), both in the fragment filter, so `store` was `any` and
 * `store.save(...)` on a method `OfflineStore` never had passed. Measured on
 * 05/12/2026 by logging the filtered diagnostics instead of dropping them: of the
 * blocks the guard compiled, 169 raised an undeclared name and 194 an unresolved
 * local import.
 *
 * Two links, both resolved to the **nearest earlier** compiled block of the page
 * that declares the name at its top level:
 *
 * - a name the block uses but does not declare is imported from that block,
 *   through an `import` appended at the end so diagnostic lines stay put;
 * - an import from a local module (`./store`, `@/lib/api`) is pointed at that
 *   block when every name it imports is declared there.
 *
 * The earlier block exports what is imported from it. A name no earlier block
 * declares — the reader's `App`, a `toast` from their UI kit — stays an
 * undeclared fragment name, as before.
 *
 * @param blocks - The page blocks, in page order.
 * @returns The same blocks, with the links written into their code.
 */
function linkPageBlocks(blocks: DocBlock[]): DocBlock[] {
    const scopes = blocks.map((block) => scopeOf(block.code));
    const exportsNeeded = blocks.map(() => new Set<string>());
    const linked = blocks.map((block) => ({ ...block }));

    const providerOf = (at: number, name: string): number => {
        for (let earlier = at - 1; earlier >= 0; earlier -= 1) {
            if (blocks[earlier].page !== blocks[at].page) return -1;
            if (scopes[earlier].declared.has(name)) return earlier;
        }
        return -1;
    };
    const specifierOf = (provider: number): string =>
        `./${linked[provider].fileName
            .split("/")
            .pop()!
            .replace(/\.tsx$/, "")}`;

    for (let at = 0; at < blocks.length; at += 1) {
        const block = blocks[at];
        const file = ts.createSourceFile("link.tsx", block.code, ts.ScriptTarget.ESNext, true);
        let code = block.code;
        const rewrites: { start: number; end: number; text: string }[] = [];

        for (const statement of file.statements) {
            if (
                !ts.isImportDeclaration(statement) ||
                !ts.isStringLiteral(statement.moduleSpecifier)
            )
                continue;
            if (!isLocalModule(statement.moduleSpecifier.text)) continue;
            const bindings = statement.importClause?.namedBindings;
            if (!bindings || !ts.isNamedImports(bindings) || statement.importClause?.name) continue;
            const names = bindings.elements.map(
                (element) => element.propertyName?.text ?? element.name.text,
            );
            const providers = new Set(names.map((name) => providerOf(at, name)));
            if (providers.size !== 1) continue;
            const [provider] = providers;
            if (provider < 0) continue;
            for (const name of names) exportsNeeded[provider].add(name);
            rewrites.push({
                start: statement.moduleSpecifier.getStart(file),
                end: statement.moduleSpecifier.getEnd(),
                text: JSON.stringify(specifierOf(provider)),
            });
        }
        for (const rewrite of rewrites.reverse()) {
            code = code.slice(0, rewrite.start) + rewrite.text + code.slice(rewrite.end);
        }

        const byProvider = new Map<number, string[]>();
        for (const name of identifiersOf(block.code)) {
            if (scopes[at].declared.has(name)) continue;
            const provider = providerOf(at, name);
            if (provider < 0) continue;
            exportsNeeded[provider].add(name);
            byProvider.set(provider, [...(byProvider.get(provider) ?? []), name]);
        }
        for (const [provider, names] of byProvider) {
            code += `\nimport { ${names.join(", ")} } from ${JSON.stringify(specifierOf(provider))};\n`;
        }
        linked[at].code = code;
    }

    for (const [at, names] of exportsNeeded.entries()) {
        const missing = [...names].filter((name) => !scopes[at].exported.has(name));
        if (missing.length > 0) linked[at].code += `\nexport { ${missing.join(", ")} };\n`;
    }
    return linked;
}

/**
 * Resolve the SDK's `@/` alias for a module imported from inside `src/`.
 *
 * The SDK's `tsconfig.json` maps `@/*` to `./src/*`, and 200+ files under
 * `src/` import through it. Without the mapping those imports do not resolve in
 * this harness, and every type they bring in turns into `any` in the examples
 * that touch it: the guard passed by vacuity exactly where it should check
 * (#691). A global `paths` entry is not the fix, because the documentation uses
 * `@/` too — for the reader's app (`@/stores/auth`, `@/lib/api`) — and those
 * must stay unresolved fragments rather than land on an SDK module that happens
 * to share the path. So the alias is applied only when the importing file
 * lives under `src/`.
 *
 * @param specifier - The module specifier as written in the import.
 * @param containingFile - Absolute path of the file that imports it.
 * @returns The specifier to resolve: an absolute `src/` path for an SDK alias,
 *   the specifier unchanged otherwise.
 */
function sdkAlias(specifier: string, containingFile: string): string {
    if (!specifier.startsWith("@/")) return specifier;
    if (!containingFile.startsWith(`${SDK_SRC}/`)) return specifier;
    return join(SDK_SRC, specifier.slice(2));
}

/**
 * Compile the blocks and return the diagnostics that indicate a broken example.
 *
 * The blocks never touch the disk: a `CompilerHost` serves them from memory at
 * paths under the repository root, so `react`, `zod` and the rest resolve from
 * the project's own `node_modules` exactly as they would for a reader's app.
 */
function compileBlocks(blocks: DocBlock[]): string[] {
    const sources = new Map(blocks.map((block) => [block.fileName, block.code]));
    const options: ts.CompilerOptions = {
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
        baseUrl: ROOT,
        paths: Object.fromEntries(
            Object.entries(ENTRIES).map(([subpath, file]) => [
                subpath === "." ? "tempest-react-sdk" : `tempest-react-sdk${subpath}`,
                [join(ROOT, file)],
            ]),
        ),
        lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    };

    const host = ts.createCompilerHost(options, true);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const directoryExists = host.directoryExists?.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);

    const resolutionCache = ts.createModuleResolutionCache(ROOT, (fileName) => fileName, options);
    host.resolveModuleNameLiterals = (literals, containingFile, redirected, compilerOptions) =>
        literals.map((literal) =>
            ts.resolveModuleName(
                sdkAlias(literal.text, containingFile),
                containingFile,
                compilerOptions,
                host,
                resolutionCache,
                redirected,
            ),
        );
    host.readFile = (fileName) => sources.get(fileName) ?? readFile(fileName);
    host.fileExists = (fileName) => sources.has(fileName) || fileExists(fileName);
    host.directoryExists = (directory) =>
        directory === BLOCKS_DIR || (directoryExists?.(directory) ?? true);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
        const code = sources.get(fileName);
        if (code === undefined)
            return getSourceFile(fileName, languageVersion, onError, shouldCreate);
        return ts.createSourceFile(fileName, code, languageVersion, true, ts.ScriptKind.TSX);
    };

    const program = ts.createProgram(
        blocks.map((block) => block.fileName),
        options,
        host,
    );
    const byFile = new Map(blocks.map((block) => [block.fileName, block]));
    const failures: string[] = [];

    for (const diagnostic of [
        ...program.getSemanticDiagnostics(),
        ...program.getSyntacticDiagnostics(),
    ]) {
        const block = diagnostic.file && byFile.get(diagnostic.file.fileName);
        if (!block || diagnostic.file === undefined) continue;

        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");
        if (FRAGMENT_CODES.has(diagnostic.code)) continue;
        if (diagnostic.code === CSS_IMPORT_CODE) continue;
        if (AMBIENT_PATTERNS.some((pattern) => pattern.test(message))) continue;

        const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        failures.push(
            `${block.page} (block ${block.index}, line ${line + 1}): TS${diagnostic.code} ${message}`,
        );
    }
    return failures;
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
