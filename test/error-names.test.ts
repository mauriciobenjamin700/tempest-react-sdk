/**
 * Guard: every error class the package exports keeps its `name` through a minifier (#963).
 *
 * A bundler renames classes, so a `name` read from the constructor (`new.target.name`,
 * `this.constructor.name`) reaches a production build as one letter: `/vision`'s eight
 * classes, built with `esbuild --minify`, reported `"t"`, `"x"`, `"p"`… up to the 0.14.0
 * vendor. Telemetry and every consumer that branches on `error.name` lose the type, and
 * nothing in the type checker or in an unminified test notices. `/tabular` and
 * `/imaging` had already paid for this and assign a literal; this sweep keeps every
 * module on that rule.
 *
 * Two checks, because each misses what the other sees:
 *
 * - the source: no file under `src/` reads `new.target.name` or `this.constructor.name`
 *   in code (prose in a docstring is fine, and the AST tells the two apart);
 * - the runtime: every `Error` subclass a module under `src/` exports is renamed to
 *   `"t"`, as the minifier would, and must still report the name it was declared with.
 *   That also catches a subclass that sets no name and inherits its parent's.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "src");

type ErrorClass = new (...args: unknown[]) => Error;

/**
 * Every non-test `.ts`/`.tsx` file under `src/`, relative to the repo root.
 *
 * @param directory - Directory to walk.
 * @returns Relative paths.
 */
function sourceFiles(directory: string = SRC): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
            ? [relative(ROOT, path)]
            : [];
    });
}

/**
 * The `new.target.name` and `this.constructor.name` reads in one file, as `line: text`.
 *
 * @param path - File relative to the repo root.
 * @returns One entry per read; empty when the file has none.
 */
function derivedNameReads(path: string): string[] {
    const source = ts.createSourceFile(
        path,
        readFileSync(join(ROOT, path), "utf8"),
        ts.ScriptTarget.Latest,
        true,
    );
    const found: string[] = [];
    const visit = (node: ts.Node): void => {
        if (ts.isPropertyAccessExpression(node) && node.name.text === "name") {
            const target = node.expression;
            const fromNewTarget =
                ts.isMetaProperty(target) && target.keywordToken === ts.SyntaxKind.NewKeyword;
            const fromConstructor =
                ts.isPropertyAccessExpression(target) &&
                target.name.text === "constructor" &&
                target.expression.kind === ts.SyntaxKind.ThisKeyword;
            if (fromNewTarget || fromConstructor) {
                const { line } = source.getLineAndCharacterOfPosition(node.getStart());
                found.push(`${path}:${line + 1}: ${node.getText()}`);
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
}

/**
 * True when the file declares an exported class with an `extends` clause.
 *
 * Only those modules can export an `Error` subclass, and importing just them keeps the
 * sweep in tens of milliseconds: importing every public entry took over 5 s.
 *
 * @param path - File relative to the repo root.
 * @returns Whether the module is worth importing.
 */
function declaresExportedSubclass(path: string): boolean {
    const source = ts.createSourceFile(
        path,
        readFileSync(join(ROOT, path), "utf8"),
        ts.ScriptTarget.Latest,
    );
    return source.statements.some(
        (statement) =>
            ts.isClassDeclaration(statement) &&
            (statement.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
            (statement.heritageClauses ?? []).some(
                (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword,
            ),
    );
}

/**
 * Every `Error` subclass a module under `src/` exports, labelled `file Name`.
 *
 * @returns `[label, class]` pairs.
 */
async function exportedErrorClasses(): Promise<Array<[string, ErrorClass]>> {
    const found: Array<[string, ErrorClass]> = [];
    for (const path of sourceFiles().filter(declaresExportedSubclass)) {
        const module = (await import(join(ROOT, path))) as Record<string, unknown>;
        for (const [name, value] of Object.entries(module)) {
            if (typeof value === "function" && value.prototype instanceof Error) {
                found.push([`${path} ${name}`, value as ErrorClass]);
            }
        }
    }
    return found;
}

/**
 * The `name` an instance reports once its class has been renamed, as a minifier would.
 *
 * @param ErrorType - The class to rename for the duration of the call.
 * @returns The instance's `name`.
 */
function nameAfterRenaming(ErrorType: ErrorClass): string {
    const original = Object.getOwnPropertyDescriptor(ErrorType, "name") as PropertyDescriptor;
    Object.defineProperty(ErrorType, "name", { value: "t", configurable: true });
    try {
        return Reflect.construct(ErrorType, ["message"]).name;
    } finally {
        Object.defineProperty(ErrorType, "name", original);
    }
}

describe("error names", () => {
    it("are never read from the constructor in src/", () => {
        expect(sourceFiles().flatMap(derivedNameReads)).toEqual([]);
    });

    it("survive a minifier renaming the class, on every exported Error subclass", async () => {
        const classes = await exportedErrorClasses();
        const labels = classes.map(([label]) => label);
        expect(labels).toContain("src/vision/core/exceptions.ts OrtVisionError");
        expect(labels).toContain("src/tabular/exceptions.ts TabularError");

        const renamed = classes
            .map(([label, ErrorType]) => [label, ErrorType.name, nameAfterRenaming(ErrorType)])
            .filter(([, declared, reported]) => declared !== reported);
        expect(renamed).toEqual([]);
    });
});
