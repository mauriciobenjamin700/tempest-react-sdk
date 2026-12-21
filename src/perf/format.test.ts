import { describe, expect, it } from "vitest";
import { formatDurationMs } from "./format";

describe("formatDurationMs — locale and units (#932)", () => {
    it("prints the pt-BR decimal comma: 4321 ms in pt-BR is 4,32 s", () => {
        expect(formatDurationMs(4321, { locale: "pt-BR" })).toBe("4,32 s");
    });

    it("climbs to minutes when allowed: 180000 ms with maxUnit min is 3 min", () => {
        expect(formatDurationMs(180000, { maxUnit: "min" })).toBe("3 min");
    });

    it("keeps an invalid value as an em dash, with or without options", () => {
        expect(formatDurationMs(Number.NaN, { locale: "pt-BR", maxUnit: "h" })).toBe("—");
        expect(formatDurationMs(Number.POSITIVE_INFINITY)).toBe("—");
        expect(formatDurationMs(-5, { maxUnit: "min" })).toBe("—");
        expect(formatDurationMs(null)).toBe("—");
        expect(formatDurationMs(undefined)).toBe("—");
    });

    it("honours a custom fallback for an absent value", () => {
        expect(formatDurationMs(null, { fallback: "n/d" })).toBe("n/d");
    });

    it("prints exactly what it printed before options existed, with no options", () => {
        const before = (value: number): string =>
            value < 1
                ? "<1 ms"
                : value < 1000
                  ? `${Math.round(value)} ms`
                  : `${(value / 1000).toFixed(2)} s`;
        for (const value of [0.04, 1, 142.6, 999.4, 1000, 4321, 59999, 180000, 3725000]) {
            expect(formatDurationMs(value)).toBe(before(value));
        }
    });

    it("switches to seconds on the printed value, so 999.6 ms is 1.00 s and not 1000 ms", () => {
        expect(formatDurationMs(999.6)).toBe("1.00 s");
        expect(formatDurationMs(999.4)).toBe("999 ms");
    });

    it("stays in seconds by default, however long the duration", () => {
        expect(formatDurationMs(180000)).toBe("180.00 s");
        expect(formatDurationMs(3725000)).toBe("3725.00 s");
    });

    it("never groups thousands, in any locale", () => {
        expect(formatDurationMs(3725000, { locale: "pt-BR" })).toBe("3725,00 s");
        expect(formatDurationMs(3725000, { locale: "en-US" })).toBe("3725.00 s");
    });

    it("shows up to one decimal in minutes and hours, without a trailing zero", () => {
        expect(formatDurationMs(90000, { maxUnit: "min", locale: "pt-BR" })).toBe("1,5 min");
        expect(formatDurationMs(5400000, { maxUnit: "h", locale: "pt-BR" })).toBe("1,5 h");
        expect(formatDurationMs(7200000, { maxUnit: "h" })).toBe("2 h");
    });

    it("stops at maxUnit min even past an hour", () => {
        expect(formatDurationMs(5400000, { maxUnit: "min" })).toBe("90 min");
    });

    it("keeps seconds under a minute when minutes are allowed", () => {
        expect(formatDurationMs(4321, { maxUnit: "h", locale: "pt-BR" })).toBe("4,32 s");
        expect(formatDurationMs(150000, { maxUnit: "h" })).toBe("2.5 min");
    });

    it("promotes 59 999 ms to 1 min instead of printing 60.00 s", () => {
        expect(formatDurationMs(59999, { maxUnit: "min" })).toBe("1 min");
        expect(formatDurationMs(59999)).toBe("60.00 s");
    });

    it("promotes 59.97 min to 1 h instead of printing 60 min", () => {
        expect(formatDurationMs(3598200, { maxUnit: "h" })).toBe("1 h");
    });

    it("fixes the fraction digits of every unit with decimals", () => {
        expect(formatDurationMs(4321, { decimals: 1, locale: "pt-BR" })).toBe("4,3 s");
        expect(formatDurationMs(180000, { maxUnit: "min", decimals: 2 })).toBe("3.00 min");
        expect(formatDurationMs(4321, { decimals: 0 })).toBe("4 s");
    });

    it("leaves milliseconds integer whatever the options", () => {
        expect(formatDurationMs(142.6, { locale: "pt-BR", decimals: 3 })).toBe("143 ms");
        expect(formatDurationMs(0.4, { locale: "pt-BR" })).toBe("<1 ms");
    });
});
