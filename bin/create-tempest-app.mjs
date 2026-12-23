#!/usr/bin/env node
// create-tempest-app — ships inside tempest-react-sdk.
//
//   npx create-tempest-app my-app         → scaffold a brand-new project folder
//   npx create-tempest-app .              → scaffold into the current directory
//   npx create-tempest-app                → same as "." (merge into the current dir)
//   npx create-tempest-app my-app --pwa   → also wire installability + web-push
//   npx create-tempest-app my-app --no-pwa → base template, without asking
//   npx create-tempest-app my-app --devtools → also add Vite DevTools (dev only)
//   npx create-tempest-app my-app --no-devtools → leave it out, without asking
//
// With neither flag of a pair, an interactive terminal is asked; a pipe, CI or
// script gets the base template without a prompt.
//
// In merge mode, files the user already has are left untouched and an existing
// package.json has the Tempest scripts/deps merged in (your name/version are
// preserved). A symlink already in the destination is never written through:
// it is skipped and reported, so a link to a folder outside the project cannot
// redirect the template there. A named destination that is itself a symlink is
// refused for the same reason. The `--pwa` flag overlays the PWA template
// (manifest, service worker, push-subscribe wiring) on top of the base.
import { cp, lstat, mkdir, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { askTerminal, resolveChoice } from "./lib/prompt/choice.mjs";
import {
    DEVTOOLS_QUESTION,
    addDevtoolsDependencies,
    enableDevtools,
} from "./lib/prompt/devtools.mjs";
import { PWA_QUESTION } from "./lib/prompt/pwa.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(__dirname, "..");
const TEMPLATE_DIR = join(PKG_ROOT, "template");
const TEMPLATE_PWA_DIR = join(PKG_ROOT, "template-pwa");

/** Files renamed on copy so they ship inside the npm tarball. */
const RENAME_ON_COPY = {
    _gitignore: ".gitignore",
    "_env.example": ".env.example",
    "_prettierrc.json": ".prettierrc.json",
};

const c = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    green: "\x1b[32m",
    cyan: "\x1b[36m",
    yellow: "\x1b[33m",
    red: "\x1b[31m",
};

function isValidName(name) {
    return /^[a-z0-9._-]+$/i.test(name) && !name.startsWith(".");
}

/** Final on-disk name for a template entry (dotfiles are unprefixed on copy). */
function finalName(entryName) {
    return RENAME_ON_COPY[entryName] ?? entryName;
}

/** Recursively collect existing file paths under `dir`, relative to it. */
async function listFiles(dir, relBase = "", out = new Set()) {
    if (!existsSync(dir)) return out;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        const rel = join(relBase, entry.name);
        if (entry.isDirectory()) {
            await listFiles(join(dir, entry.name), rel, out);
        } else {
            out.add(rel);
        }
    }
    return out;
}

async function isEmptyDir(dir) {
    if (!existsSync(dir)) return true;
    const entries = await readdir(dir);
    return entries.filter((e) => e !== ".git").length === 0;
}

/**
 * Read the SDK's own version so the generated app pins a matching range.
 *
 * This is why `template/package.json` deliberately does **not** list
 * `tempest-react-sdk` in its dependencies: every write path below stamps the
 * live version over whatever is there, so a literal range in the template is a
 * dead value that only drifts (it sat at `^0.27.0` fifteen minors after the
 * fact) and misleads whoever reads the file. `test/scaffold-template.test.ts`
 * keeps it out.
 */
async function readSdkVersion() {
    try {
        const pkg = JSON.parse(await readFile(join(PKG_ROOT, "package.json"), "utf8"));
        return pkg.version ?? "latest";
    } catch {
        return "latest";
    }
}

/**
 * Whether `path` exists in the destination as a symbolic link.
 *
 * Checked with `lstat`, which does not follow the link: `mkdir(recursive)` and
 * `cp` both would, and that is how a `src -> ../elsewhere` link turned a merge
 * into writes outside the project (#436).
 *
 * @param {string} path - Absolute destination path.
 * @returns {Promise<boolean>}
 */
async function isSymlink(path) {
    try {
        return (await lstat(path)).isSymbolicLink();
    } catch {
        return false;
    }
}

/**
 * Whether the real location of `path`'s parent directory sits inside `root`.
 *
 * Second line behind {@link isSymlink}: it catches a link that appears in an
 * ancestor the copy did not create itself. A folder whose name merely starts
 * with two dots (`..cache`) is inside; only `..` itself or a `../` prefix is not.
 *
 * Both checks run immediately before each `mkdir`/`cp`, but nothing makes the
 * check and the write one atomic step: a process that swaps a folder for a
 * symlink in that window can still redirect the write. Node offers no
 * `openat`/`O_NOFOLLOW` walk to close it, and the attacker would need to be
 * racing the scaffold inside the user's own project folder, so this residual
 * TOCTOU window is an accepted risk.
 *
 * @param {string} realRoot - `realpath` of the destination root.
 * @param {string} path - Absolute destination path about to be written.
 * @returns {Promise<boolean>}
 */
async function parentInside(realRoot, path) {
    const parent = await realpath(dirname(path));
    const rel = relative(realRoot, parent);
    return !(rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel));
}

/**
 * Copy a template tree into `destDir`. `package.json` is handled separately;
 * any path already present in `protect` (the user's own files) is skipped and
 * recorded, and so is any symlink in the destination, which is never written
 * through. Everything else is overwritten, so a later overlay wins over the
 * base it sits on.
 *
 * Template entries are written straight under their final name
 * (`_gitignore` → `.gitignore`), so no rename pass over the destination is
 * needed; the one that existed renamed the user's own `_gitignore` files too.
 */
async function copyTree(srcDir, destDir, protect, skipped, realRoot, relBase = "") {
    const entries = await readdir(srcDir, { withFileTypes: true });
    for (const entry of entries) {
        const rel = join(relBase, finalName(entry.name));
        const from = join(srcDir, entry.name);
        const to = join(destDir, finalName(entry.name));
        if (entry.name === "package.json" && !entry.isDirectory()) continue;
        if ((await isSymlink(to)) || !(await parentInside(realRoot, to))) {
            skipped.add(rel);
            continue;
        }
        if (entry.isDirectory()) {
            await mkdir(to, { recursive: true });
            await copyTree(from, to, protect, skipped, realRoot, rel);
        } else if (protect.has(rel)) {
            skipped.add(rel);
        } else {
            await cp(from, to);
        }
    }
}

/** Stamp the SDK version into a fresh package.json. */
async function writeFreshPackageJson(destDir, name, sdkVersion) {
    const pkg = JSON.parse(await readFile(join(TEMPLATE_DIR, "package.json"), "utf8"));
    pkg.name = name;
    pkg.dependencies["tempest-react-sdk"] = `^${sdkVersion}`;
    await writeFile(join(destDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
}

/**
 * Merge Tempest scripts + deps into an existing package.json (non-destructive).
 *
 * The template's `overrides` are merged too, when it declares any: they carry
 * dependency-tree fixes (0.86.0–0.90.0 forced a patched `minimatch` under
 * `@typescript-eslint/typescript-estree` until `typescript-eslint` 8.73.0 shipped
 * it), and dropping them would leave a merged project with the `npm audit`
 * findings a fresh scaffold does not have. An override the project already
 * declares for the same package wins.
 *
 * A dependency the project already declares wins too, as `docs/scaffold.md`
 * promises. It used to be the other way round, which went unnoticed while the
 * template declared only the React peers; once it also declared `zod` (#747), a
 * merge rewrote a project's `zod ^3` to `^4` without a word. `tempest-react-sdk`
 * is the exception: it is always pinned to the SDK running the scaffold.
 *
 * `devDependencies` go the other way: the template's range wins. The generated
 * `eslint.config.js`, `.prettierrc.json` and `tsconfig.json` are written for the
 * toolchain the template declares (ESLint 10 flat config, the
 * `typescript-eslint` floor that clears GHSA-g3hv-75wg-m249, TypeScript `~6.0`),
 * and keeping an older range from the project leaves `npm run lint` and
 * `npm audit` failing on a scaffold that passes both fresh. Every range that was
 * replaced is returned so the CLI can say so (#786): a silent rewrite of the
 * project's TypeScript is what `docs/scaffold.md` promised not to do with
 * dependencies.
 *
 * @param {string} destDir - Project folder holding the existing `package.json`.
 * @param {string} sdkVersion - Version of the SDK running the scaffold.
 * @returns {Promise<Array<{ name: string, from: string, to: string }>>} The
 *   project's `devDependencies` whose range the template replaced.
 */
async function mergePackageJson(destDir, sdkVersion) {
    const tpl = JSON.parse(await readFile(join(TEMPLATE_DIR, "package.json"), "utf8"));
    const target = JSON.parse(await readFile(join(destDir, "package.json"), "utf8"));
    const ownDev = target.devDependencies ?? {};
    const replaced = Object.entries(tpl.devDependencies ?? {})
        .filter(([name, range]) => ownDev[name] !== undefined && ownDev[name] !== range)
        .map(([name, range]) => ({ name, from: ownDev[name], to: range }));

    target.type ??= "module";
    target.scripts = { ...tpl.scripts, ...(target.scripts ?? {}) };
    target.dependencies = { ...tpl.dependencies, ...(target.dependencies ?? {}) };
    target.dependencies["tempest-react-sdk"] = `^${sdkVersion}`;
    target.devDependencies = { ...ownDev, ...tpl.devDependencies };
    if (tpl.overrides) target.overrides = { ...tpl.overrides, ...(target.overrides ?? {}) };

    await writeFile(join(destDir, "package.json"), JSON.stringify(target, null, 2) + "\n");
    return replaced;
}

/**
 * Fold the PWA package.json patch into the just-written one: PWA scripts win
 * (e.g. `build` also bundles the service worker), deps/devDeps are added.
 */
async function applyPwaPackageJson(destDir) {
    const patch = JSON.parse(await readFile(join(TEMPLATE_PWA_DIR, "package.json"), "utf8"));
    const target = JSON.parse(await readFile(join(destDir, "package.json"), "utf8"));

    target.scripts = { ...(target.scripts ?? {}), ...(patch.scripts ?? {}) };
    target.dependencies = { ...(target.dependencies ?? {}), ...(patch.dependencies ?? {}) };
    target.devDependencies = {
        ...(target.devDependencies ?? {}),
        ...(patch.devDependencies ?? {}),
    };

    await writeFile(join(destDir, "package.json"), JSON.stringify(target, null, 2) + "\n");
}

/**
 * Install and switch on Vite DevTools in the project just written.
 *
 * A `vite.config.ts` the scaffold did not write belongs to the user and is left
 * alone; the caller then prints the line to add.
 *
 * @param {string} destDir - Project folder.
 * @param {boolean} ownsConfig - Whether the scaffold wrote `vite.config.ts`.
 * @returns {Promise<void>}
 */
async function applyDevtools(destDir, ownsConfig) {
    const pkgPath = join(destDir, "package.json");
    const pkg = addDevtoolsDependencies(JSON.parse(await readFile(pkgPath, "utf8")));
    await writeFile(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
    if (!ownsConfig) return;
    const configPath = join(destDir, "vite.config.ts");
    await writeFile(configPath, enableDevtools(await readFile(configPath, "utf8")));
}

function parseArgs(argv) {
    const rest = argv.slice(2);
    const flags = new Set(rest.filter((a) => a.startsWith("--")));
    const positionals = rest.filter((a) => !a.startsWith("--"));
    return { name: positionals[0], flags };
}

async function main() {
    console.log(`\n${c.bold}${c.cyan}create-tempest-app${c.reset}\n`);

    if (!existsSync(TEMPLATE_DIR)) {
        console.error(`${c.red}✗ Template not found at ${TEMPLATE_DIR}${c.reset}`);
        process.exit(1);
    }

    const { name: arg, flags } = parseArgs(process.argv);
    const prompt = {
        flags,
        interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
        ask: askTerminal,
    };
    const pwa = await resolveChoice({ name: "pwa", question: PWA_QUESTION, ...prompt });
    const devtools = await resolveChoice({
        name: "devtools",
        question: DEVTOOLS_QUESTION,
        ...prompt,
    });

    if (pwa && !existsSync(TEMPLATE_PWA_DIR)) {
        console.error(`${c.red}✗ PWA template not found at ${TEMPLATE_PWA_DIR}${c.reset}`);
        process.exit(1);
    }

    const sdkVersion = await readSdkVersion();
    const mergeMode = arg === "." || arg === undefined;

    // Resolve destination + validate.
    let destDir;
    if (mergeMode) {
        destDir = process.cwd();
        console.log(`${c.dim}Scaffolding into the current directory…${c.reset}`);
    } else {
        if (!isValidName(arg)) {
            console.error(`${c.red}✗ Invalid project name: "${arg}"${c.reset}`);
            process.exit(1);
        }
        destDir = resolve(process.cwd(), arg);
        if (await isSymlink(destDir)) {
            console.error(
                `${c.red}✗ "${arg}" is a symbolic link; the project would be created where it points.${c.reset}`,
            );
            console.error(
                `${c.dim}  Create the project at the real path, or remove the link.${c.reset}`,
            );
            process.exit(1);
        }
        if (!(await isEmptyDir(destDir))) {
            console.error(`${c.red}✗ Directory "${arg}" exists and is not empty.${c.reset}`);
            console.error(
                `${c.dim}  Use "create-tempest-app ." to merge into the current directory.${c.reset}`,
            );
            process.exit(1);
        }
        await mkdir(destDir, { recursive: true });
        console.log(`${c.dim}Scaffolding into ${destDir}…${c.reset}`);
    }
    if (pwa) console.log(`${c.dim}PWA mode: installability + web-push wiring.${c.reset}`);

    // Snapshot the user's own files so neither copy pass clobbers them.
    const protect = await listFiles(destDir);
    const hadPkg = protect.has("package.json");
    const skipped = new Set();
    const realRoot = await realpath(destDir);

    await copyTree(TEMPLATE_DIR, destDir, protect, skipped, realRoot);
    if (pwa) await copyTree(TEMPLATE_PWA_DIR, destDir, protect, skipped, realRoot);

    const pkgIsLink = await isSymlink(join(destDir, "package.json"));
    if (pkgIsLink) {
        skipped.add("package.json");
    } else if (hadPkg) {
        const replaced = await mergePackageJson(destDir, sdkVersion);
        console.log(`${c.dim}Merged scripts + deps into existing package.json.${c.reset}`);
        if (replaced.length) {
            console.log(
                `\n${c.yellow}Replaced ${replaced.length} devDependency range(s) with the template's:${c.reset}`,
            );
            for (const { name, from, to } of replaced) {
                console.log(`  ${c.dim}· ${name}: ${from} → ${to}${c.reset}`);
            }
        }
    } else {
        const name = mergeMode ? (destDir.split("/").pop() || "tempest-app").toLowerCase() : arg;
        await writeFreshPackageJson(destDir, name, sdkVersion);
    }
    if (pwa && !pkgIsLink) await applyPwaPackageJson(destDir);
    const ownsConfig = !skipped.has("vite.config.ts");
    if (devtools && !pkgIsLink) await applyDevtools(destDir, ownsConfig);

    if (skipped.size) {
        console.log(`\n${c.yellow}Skipped ${skipped.size} existing file(s):${c.reset}`);
        for (const f of skipped) console.log(`  ${c.dim}· ${f}${c.reset}`);
    }

    console.log(`\n${c.green}✓ Done!${c.reset} Next steps:\n`);
    if (!mergeMode) console.log(`  ${c.bold}cd ${arg}${c.reset}`);
    console.log(`  ${c.bold}npm install${c.reset}`);
    if (!protect.has(".env")) console.log(`  ${c.bold}cp .env.example .env${c.reset}`);
    console.log(`  ${c.bold}npm run dev${c.reset}`);
    if (pwa) {
        console.log(
            `\n${c.dim}PWA: set VITE_VAPID_PUBLIC_KEY in .env, then test installability${c.reset}`,
        );
        console.log(
            `${c.dim}and push with a production build: ${c.reset}${c.bold}npm run build && npm run preview${c.reset}`,
        );
    }
    if (devtools && pkgIsLink) {
        console.log(
            `\n${c.yellow}Vite DevTools was not added: package.json is a symbolic link.${c.reset}`,
        );
    } else if (devtools) {
        console.log(
            `\n${c.dim}DevTools: the dock asks for the 6-digit code printed in this terminal by npm run dev.${c.reset}`,
        );
        if (!ownsConfig) {
            console.log(
                `${c.yellow}Your vite.config.ts was kept — turn it on there: ${c.reset}${c.bold}createViteConfig({ devtools: true })${c.reset}`,
            );
        }
    }
    console.log();
}

main().catch((err) => {
    console.error(`${c.red}✗ ${err instanceof Error ? err.message : String(err)}${c.reset}`);
    process.exit(1);
});
