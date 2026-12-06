/**
 * The machinery that compiles code examples against the SDK, shared by the two
 * guards that use it: `docs-guard.test.ts` (fenced blocks of the published
 * pages) and `jsdoc-examples.test.ts` (the `@example` blocks of the JSDoc in
 * `src/`, which ship in the `.d.ts`).
 *
 * Blocks are compiled from memory through a custom `CompilerHost`: they get
 * paths inside the repository so Node module resolution finds `react` and the
 * SDK's own dependencies, but nothing is ever written to disk.
 */
import { join, resolve } from "node:path";
import ts from "typescript";

export const ROOT = resolve(__dirname, "..");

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
export const ENTRIES: Record<string, string> = {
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
export const FRAGMENT_CODES: ReadonlySet<number> = new Set([
    2307, 2304, 2300, 2395, 2440, 2503, 2552, 2593, 2657, 2695, 1108, 1109, 7006, 7031, 18004,
    18046,
]);

/**
 * Diagnostics caused by ambient types an app has and this harness does not:
 * `vite/client` (`import.meta.env`) and the service-worker lib
 * (`ExtendableEvent.waitUntil`). Matched on message because the same codes
 * carry real defects in other situations.
 */
export const AMBIENT_PATTERNS: readonly RegExp[] = [/ImportMeta/, /waitUntil/];

/**
 * Time the single compile of every documented example may take.
 *
 * One TypeScript program over 400+ blocks takes ~36 s on an idle machine.
 * `make check` runs on the developer's machine since the CI stopped testing
 * (#521), alongside other work, and the 120 s it had failed it by timeout with
 * correct docs: 129.5 s, 158 s and 282 s measured on 2026-11-01/02 with other
 * suites running. The ceiling only has to separate "slow" from "hung".
 */
export const COMPILE_TIMEOUT = 600_000;

/** CSS side-effect imports (`tempest-react-sdk/styles.css`), which carry no types. */
export const CSS_IMPORT_CODE = 2882;

/**
 * One example handed to the compiler.
 *
 * `page` groups the blocks that build on each other (a docs page, a source
 * file), `index` is the block's position in it, and `firstLine`, when the block
 * was cut out of a larger file, is the line of that file its first line sits on,
 * so a failure points at the line to edit instead of at the block.
 */
export interface DocBlock {
    page: string;
    index: number;
    fileName: string;
    code: string;
    firstLine?: number;
}

/** The SDK's own source tree, the only place where `@/` means `src/`. */
export const SDK_SRC = join(ROOT, "src");

/**
 * Where the blocks live while compiled. The folder is never created: the host
 * answers for it, because TypeScript skips a directory it believes absent and a
 * block importing an earlier one would not resolve.
 */
export const BLOCKS_DIR = join(ROOT, ".docs-blocks");

/** The names a block declares at its top level, and the ones it already exports. */
export interface BlockScope {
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
export function scopeOf(code: string): BlockScope {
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
export function identifiersOf(code: string): Set<string> {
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
export function isLocalModule(specifier: string): boolean {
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
export function linkPageBlocks(blocks: DocBlock[]): DocBlock[] {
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

/** The compiler options every block is checked under: a strict, bundler-resolved app. */
const OPTIONS: ts.CompilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    moduleDetection: ts.ModuleDetectionKind.Force,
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

/**
 * Build one program over the blocks, served from memory.
 *
 * The blocks never touch the disk: a `CompilerHost` serves them from memory at
 * paths under the repository root, so `react`, `zod` and the rest resolve from
 * the project's own `node_modules` exactly as they would for a reader's app.
 * `moduleDetection: force` makes every block a module even without an `import`,
 * so two blocks declaring the same `const api` do not collide in a shared
 * script scope.
 *
 * @param blocks - The blocks to compile.
 * @param extraRoots - Files on disk added as roots (the SDK entries, when the
 *   caller reads their exports through the checker).
 * @param oldProgram - A program whose unchanged source files are reused.
 * @returns The program; nothing is checked until diagnostics are asked for.
 */
export function createBlockProgram(
    blocks: readonly DocBlock[],
    extraRoots: readonly string[] = [],
    oldProgram?: ts.Program,
): ts.Program {
    const sources = new Map(blocks.map((block) => [block.fileName, block.code]));
    const host = ts.createCompilerHost(OPTIONS, true);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const directoryExists = host.directoryExists?.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);

    const resolutionCache = ts.createModuleResolutionCache(ROOT, (fileName) => fileName, OPTIONS);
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

    return ts.createProgram({
        rootNames: [...blocks.map((block) => block.fileName), ...extraRoots],
        options: OPTIONS,
        host,
        oldProgram,
    });
}

/** One diagnostic raised inside a block, located in the block and in its source. */
export interface BlockDiagnostic {
    block: DocBlock;
    code: number;
    message: string;
    syntactic: boolean;
    location: string;
}

/**
 * Every diagnostic raised inside the blocks, nothing filtered.
 *
 * Diagnostics are asked per block file, never for the whole program: the SDK's
 * own files are type-checked only as far as a block reaches into them, which is
 * the part `tsc -b` does not already guard.
 *
 * @param program - A program built by `createBlockProgram`.
 * @param blocks - The blocks it was built over.
 * @returns The diagnostics, located on the source line when the block has a
 *   `firstLine`.
 */
export function blockDiagnostics(
    program: ts.Program,
    blocks: readonly DocBlock[],
): BlockDiagnostic[] {
    const found: BlockDiagnostic[] = [];
    for (const block of blocks) {
        const file = program.getSourceFile(block.fileName);
        if (file === undefined) continue;
        const tagged: { diagnostic: ts.Diagnostic; syntactic: boolean }[] = [
            ...program
                .getSyntacticDiagnostics(file)
                .map((diagnostic) => ({ diagnostic, syntactic: true })),
            ...program
                .getSemanticDiagnostics(file)
                .map((diagnostic) => ({ diagnostic, syntactic: false })),
        ];
        for (const { diagnostic, syntactic } of tagged) {
            const { line } = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
            found.push({
                block,
                code: diagnostic.code,
                message: ts.flattenDiagnosticMessageText(diagnostic.messageText, " "),
                syntactic,
                location:
                    block.firstLine === undefined
                        ? `${block.page} (block ${block.index}, line ${line + 1})`
                        : `${block.page}:${block.firstLine + line} (example ${block.index})`,
            });
        }
    }
    return found;
}

/**
 * Whether a diagnostic is one a deliberately partial example is expected to
 * raise: a fragment name, a stylesheet import, or an ambient type an app has.
 *
 * @param diagnostic - A diagnostic from `blockDiagnostics`.
 * @returns True when it says nothing about the SDK.
 */
export function isFragmentDiagnostic(diagnostic: BlockDiagnostic): boolean {
    return (
        FRAGMENT_CODES.has(diagnostic.code) ||
        diagnostic.code === CSS_IMPORT_CODE ||
        AMBIENT_PATTERNS.some((pattern) => pattern.test(diagnostic.message))
    );
}

/**
 * Compile the blocks and return the diagnostics that indicate a broken example.
 *
 * @param blocks - The blocks to compile.
 * @returns One `location: TSnnnn message` line per diagnostic outside the
 *   fragment filter.
 */
export function compileBlocks(blocks: DocBlock[]): string[] {
    return blockDiagnostics(createBlockProgram(blocks), blocks)
        .filter((diagnostic) => !isFragmentDiagnostic(diagnostic))
        .map((diagnostic) => `${diagnostic.location}: TS${diagnostic.code} ${diagnostic.message}`);
}
