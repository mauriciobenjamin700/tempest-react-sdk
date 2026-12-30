import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(new URL(import.meta.url).pathname), "..");
const MANIFEST_PATH = join(ROOT, "dist", "styles", "manifest.json");
const STYLES_DIR = join(ROOT, "dist", "styles");

interface StyleManifest {
    core: string;
    components: Record<string, string[]>;
}

function readManifest(): StyleManifest | null {
    if (!existsSync(MANIFEST_PATH)) return null;
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as StyleManifest;
}

describe("dist/styles/manifest.json", () => {
    it("records FormField with no stylesheet of its own instead of Form.css", () => {
        const manifest = readManifest();
        if (!manifest) return;
        expect(manifest.components.FormField).toEqual([]);
        expect(manifest.components.Form).toEqual(["component/Form.css"]);
    });

    it("includes only real Toast runtime exports (ToastProvider and useToast)", () => {
        const manifest = readManifest();
        if (!manifest) return;
        expect(manifest.components.ToastProvider).toContain("component/Toast.css");
        expect(manifest.components.useToast).toContain("component/Toast.css");
        expect(manifest.components).not.toHaveProperty("Toast");
    });

    it("includes ./charts components with their transitive EmptyState and Skeleton sheets", () => {
        const manifest = readManifest();
        if (!manifest) return;
        for (const name of ["AreaChart", "BarChart", "LineChart", "PieChart", "RadarChart"]) {
            expect(manifest.components[name]).toEqual([
                "component/EmptyState.css",
                "component/Skeleton.css",
            ]);
        }
    });

    it("references only stylesheets that exist under dist/styles/", () => {
        const manifest = readManifest();
        if (!manifest) return;
        const missing: string[] = [];
        for (const [name, sheets] of Object.entries(manifest.components)) {
            for (const sheet of sheets) {
                if (!existsSync(join(STYLES_DIR, sheet))) {
                    missing.push(`${name}: ${sheet}`);
                }
            }
        }
        expect(missing).toEqual([]);
    });
});
