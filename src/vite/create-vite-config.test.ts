// @vitest-environment node
import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { createViteConfig, resolveDevtools } from "./create-vite-config";

interface ResolvedConfig {
    plugins?: unknown[];
    resolve?: { alias?: Record<string, string> };
    server?: {
        port?: number;
        host?: string | boolean;
        open?: boolean;
        proxy?: Record<string, { target: string; changeOrigin: boolean }>;
    };
}

describe("createViteConfig", () => {
    it("aliases @ to the src directory by default", () => {
        const config = createViteConfig() as ResolvedConfig;
        expect(config.resolve?.alias?.["@"]).toBe(resolve(process.cwd(), "src"));
    });

    it("respects a custom srcDir and merges extra aliases", () => {
        const config = createViteConfig({
            srcDir: "app",
            alias: { "~": "/lib" },
        }) as ResolvedConfig;
        expect(config.resolve?.alias?.["@"]).toBe(resolve(process.cwd(), "app"));
        expect(config.resolve?.alias?.["~"]).toBe("/lib");
    });

    it("applies dev-server defaults and overrides", () => {
        const config = createViteConfig({ port: 4000, host: true, open: true }) as ResolvedConfig;
        expect(config.server?.port).toBe(4000);
        expect(config.server?.host).toBe(true);
        expect(config.server?.open).toBe(true);
    });

    it("expands string proxy entries to changeOrigin targets", () => {
        const config = createViteConfig({
            proxy: { "/api": "http://127.0.0.1:8000" },
        }) as ResolvedConfig;
        expect(config.server?.proxy?.["/api"]).toEqual({
            target: "http://127.0.0.1:8000",
            changeOrigin: true,
        });
    });

    it("includes the react plugin, loaded when the config is built", async () => {
        const config = createViteConfig() as ResolvedConfig;
        const resolved = (await Promise.all((config.plugins ?? []) as unknown[])).flat(Infinity);
        const names = resolved.map((p) => (p as { name?: string } | null)?.name ?? "");
        expect(names).toContain("vite:react-babel");
    });
});

describe("createViteConfig — proxy objects and plugin merging", () => {
    it("passes a proxy object through untouched", () => {
        const config = createViteConfig({
            proxy: { "/api": { target: "http://127.0.0.1:8000", ws: true } },
        }) as { server?: { proxy?: Record<string, unknown> } };
        expect(config.server?.proxy?.["/api"]).toEqual({
            target: "http://127.0.0.1:8000",
            ws: true,
        });
    });

    it("concatenates plugins from the base and the overrides", () => {
        const marker = { name: "extra-plugin" };
        const config = createViteConfig({ plugins: [marker] }) as { plugins?: unknown[] };
        expect(config.plugins).toContain(marker);
        expect((config.plugins ?? []).length).toBeGreaterThan(1);
    });
});

describe("createViteConfig — icons plugin", () => {
    /** Plugin names present in a config, flattened out of nested plugin arrays. */
    function pluginNames(config: unknown): string[] {
        const plugins = (config as { plugins?: unknown[] }).plugins ?? [];
        return plugins.flat(Infinity).map((p) => (p as { name?: string })?.name ?? "");
    }

    it("wires tempestIcons by default", () => {
        expect(pluginNames(createViteConfig())).toContain("tempest-icons");
    });

    it("leaves it out when icons is false", () => {
        expect(pluginNames(createViteConfig({ icons: false }))).not.toContain("tempest-icons");
    });

    it("wires it when icons is an options object", () => {
        expect(pluginNames(createViteConfig({ icons: { include: ["save"] } }))).toContain(
            "tempest-icons",
        );
    });

    it("keeps the icons plugin ahead of user plugins, so the scan sees the tree first", () => {
        const marker = { name: "extra-plugin" };
        const names = pluginNames(createViteConfig({ plugins: [marker] }));
        expect(names.indexOf("tempest-icons")).toBeLessThan(names.indexOf("extra-plugin"));
    });
});

describe("createViteConfig — vitest plugin", () => {
    it("always wires tempestVitest, so a suite built on this config can import the SDK", () => {
        const names = (
            (createViteConfig({ icons: false }) as { plugins?: unknown[] }).plugins ?? []
        )
            .flat(Infinity)
            .map((p) => (p as { name?: string })?.name ?? "");
        expect(names).toContain("tempest-vitest");
    });
});

describe("createViteConfig — Vite DevTools", () => {
    it("is off by default, leaving no devtools key", () => {
        expect(createViteConfig()).not.toHaveProperty("devtools");
        expect(createViteConfig({ devtools: false })).not.toHaveProperty("devtools");
    });

    it("true turns it on for the dev server only", () => {
        expect(createViteConfig({ devtools: true })).toMatchObject({
            devtools: { apply: "serve" },
        });
    });

    it("an object reaches Vite and may widen apply", () => {
        expect(resolveDevtools({ builtinDevTools: false }, "8.3.0")).toEqual({
            apply: "serve",
            builtinDevTools: false,
        });
        expect(resolveDevtools({ apply: "all" }, "9.0.0")).toEqual({ apply: "all" });
    });

    it.each(["5.4.0", "7.3.1", "8.2.9"])("refuses Vite %s, which would ignore it", (version) => {
        expect(() => resolveDevtools(true, version)).toThrow(/needs Vite 8\.3 or newer/);
        expect(resolveDevtools(false, version)).toBeUndefined();
    });
});
