import { afterEach, describe, expect, it, vi } from "vitest";

import { setDevBuild } from "@/utils/dev-mode";
import { combineTelemetryAdapters } from "./combine-adapters";
import type { TelemetryAdapter } from "./types";

/** An adapter whose members are all spies. */
function spyAdapter(overrides: Partial<TelemetryAdapter> = {}): TelemetryAdapter {
    return {
        init: vi.fn(),
        identify: vi.fn(),
        track: vi.fn(),
        captureException: vi.fn(),
        flush: vi.fn(),
        ...overrides,
    };
}

/** An adapter that fails in every member. */
function brokenAdapter(): TelemetryAdapter {
    const fail = (): never => {
        throw new Error("boom");
    };
    return spyAdapter({
        init: () => Promise.reject(new Error("init")),
        identify: fail,
        track: fail,
        captureException: fail,
        flush: fail,
    });
}

afterEach(() => {
    vi.restoreAllMocks();
    setDevBuild(undefined);
});

describe("combineTelemetryAdapters", () => {
    it("sends every call to every adapter, in order", async () => {
        const calls: string[] = [];
        const first = spyAdapter({ track: () => void calls.push("first") });
        const second = spyAdapter({ track: () => void calls.push("second") });
        const combined = combineTelemetryAdapters(first, second);
        const error = new Error("x");

        await combined.init?.();
        combined.identify({ id: "1" });
        combined.track({ name: "saved" });
        combined.captureException(error, { screen: "home" });
        await combined.flush?.();

        for (const adapter of [first, second]) {
            expect(adapter.init).toHaveBeenCalledTimes(1);
            expect(adapter.identify).toHaveBeenCalledWith({ id: "1" });
            expect(adapter.captureException).toHaveBeenCalledWith(error, { screen: "home" });
            expect(adapter.flush).toHaveBeenCalledTimes(1);
        }
        expect(calls).toEqual(["first", "second"]);
    });

    it("isolates an adapter that fails, and warns in development", async () => {
        setDevBuild(true);
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const healthy = spyAdapter();
        const combined = combineTelemetryAdapters(brokenAdapter(), healthy);

        await expect(combined.init?.()).resolves.toBeUndefined();
        combined.identify(null);
        combined.track({ name: "saved" });
        combined.captureException(new Error("x"));
        await expect(combined.flush?.()).resolves.toBeUndefined();

        expect(healthy.init).toHaveBeenCalledTimes(1);
        expect(healthy.identify).toHaveBeenCalledWith(null);
        expect(healthy.track).toHaveBeenCalledWith({ name: "saved" });
        expect(healthy.captureException).toHaveBeenCalledTimes(1);
        expect(healthy.flush).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls.map(([message]) => message)).toEqual([
            "[telemetry] an adapter failed in init",
            "[telemetry] an adapter failed in identify",
            "[telemetry] an adapter failed in track",
            "[telemetry] an adapter failed in captureException",
            "[telemetry] an adapter failed in flush",
        ]);
    });

    it("stays quiet about a failing adapter in production", () => {
        setDevBuild(false);
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        combineTelemetryAdapters(brokenAdapter()).track({ name: "saved" });
        expect(warn).not.toHaveBeenCalled();
    });

    it("accepts adapters without init and flush, and no adapter at all", async () => {
        const minimal: TelemetryAdapter = {
            identify: vi.fn(),
            track: vi.fn(),
            captureException: vi.fn(),
        };
        await expect(combineTelemetryAdapters(minimal).init?.()).resolves.toBeUndefined();
        await expect(combineTelemetryAdapters(minimal).flush?.()).resolves.toBeUndefined();
        expect(() => combineTelemetryAdapters().track({ name: "saved" })).not.toThrow();
    });

    it("keeps the adapters it was given, whatever happens to the caller's array", () => {
        const adapter = spyAdapter();
        const list = [adapter];
        const combined = combineTelemetryAdapters(...list);
        list.pop();
        combined.track({ name: "saved" });
        expect(adapter.track).toHaveBeenCalledTimes(1);
    });
});
