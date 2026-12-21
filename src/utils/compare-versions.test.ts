import { describe, expect, it } from "vitest";
import { compareVersions } from "./compare-versions";

describe("compareVersions", () => {
    it("returns 0 for equal versions and for a missing trailing zero", () => {
        expect(compareVersions("1.2.3", "1.2.3")).toBe(0);
        expect(compareVersions("1.2", "1.2.0")).toBe(0);
        expect(compareVersions("1", "1.0.0.0")).toBe(0);
    });

    it("orders segments as numbers, not as text", () => {
        expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
        expect(compareVersions("10.0.0", "9.99.99")).toBe(1);
        expect(compareVersions("1.02", "1.2")).toBe(0);
    });

    it("answers -1 when current is older than minimum and 1 when newer", () => {
        expect(compareVersions("1.2.0", "1.2.1")).toBe(-1);
        expect(compareVersions("1.2.1", "1.2.0")).toBe(1);
        expect(compareVersions("1.2.3.4", "1.2.3")).toBe(1);
    });

    it("drops a leading v and surrounding whitespace", () => {
        expect(compareVersions("v1.10.0", "1.2.9")).toBe(1);
        expect(compareVersions("  V2.0.0 ", "2.0.0")).toBe(0);
    });

    it("ignores pre-release and build suffixes, matching the native SDK rather than strict semver", () => {
        expect(compareVersions("2.0.0-beta.1", "2.0.0")).toBe(0);
        expect(compareVersions("2.0.0+build.7", "2.0.0")).toBe(0);
        expect(compareVersions("1.9.9-rc.1", "2.0.0")).toBe(-1);
    });

    it("reads an empty string and a non-numeric segment as 0", () => {
        expect(compareVersions("", "0.0.1")).toBe(-1);
        expect(compareVersions("", "")).toBe(0);
        expect(compareVersions("1.x.5", "1.0.5")).toBe(0);
    });
});
