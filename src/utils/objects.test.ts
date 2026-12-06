import { describe, expect, it } from "vitest";
import { deepMerge, isEmpty, omit, pick } from "./objects";

describe("pick", () => {
    it("keeps only the requested keys", () => {
        expect(pick({ id: 1, name: "Ana", age: 30 }, ["id", "name"])).toEqual({
            id: 1,
            name: "Ana",
        });
    });

    it("skips keys missing from the source", () => {
        const obj = { a: 1 } as { a: number; b?: number };
        expect(pick(obj, ["a", "b"])).toEqual({ a: 1 });
    });

    it("does not mutate the input", () => {
        const obj = { a: 1, b: 2 };
        pick(obj, ["a"]);
        expect(obj).toEqual({ a: 1, b: 2 });
    });

    it("returns an empty object when no keys are given", () => {
        expect(pick({ a: 1 }, [])).toEqual({});
    });
});

describe("omit", () => {
    it("removes the requested keys", () => {
        expect(omit({ id: 1, name: "Ana", age: 30 }, ["age"])).toEqual({
            id: 1,
            name: "Ana",
        });
    });

    it("does not mutate the input", () => {
        const obj = { a: 1, b: 2 };
        omit(obj, ["b"]);
        expect(obj).toEqual({ a: 1, b: 2 });
    });

    it("returns a shallow copy when no keys are removed", () => {
        const obj = { a: 1 };
        const result = omit(obj, []);
        expect(result).toEqual({ a: 1 });
        expect(result).not.toBe(obj);
    });
});

describe("deepMerge", () => {
    it("merges nested plain objects recursively", () => {
        interface Config {
            a?: number;
            nested?: { x?: number; y?: number; z?: number };
        }
        const result = deepMerge<Config>(
            { a: 1, nested: { x: 1, y: 2 } },
            { nested: { y: 20, z: 30 } },
        );
        expect(result).toEqual({ a: 1, nested: { x: 1, y: 20, z: 30 } });
    });

    it("replaces arrays instead of merging them", () => {
        expect(deepMerge({ tags: ["a", "b"] }, { tags: ["c"] })).toEqual({ tags: ["c"] });
    });

    it("replaces non-plain values like dates", () => {
        const next = new Date("2020-01-01");
        const result = deepMerge({ when: new Date("2010-01-01") }, { when: next });
        expect(result.when).toBe(next);
    });

    it("does not mutate target or source", () => {
        const target = { nested: { x: 1 } };
        const source = { nested: { y: 2 } } as Partial<{ nested: { x: number; y: number } }>;
        deepMerge(target, source);
        expect(target).toEqual({ nested: { x: 1 } });
        expect(source).toEqual({ nested: { y: 2 } });
    });

    it("adds new top-level keys from source", () => {
        const result = deepMerge({ a: 1 } as { a: number; b?: number }, { b: 2 });
        expect(result).toEqual({ a: 1, b: 2 });
    });

    /**
     * #874: the source was typed `Partial<T>`, optional on the top level only,
     * so a nested partial over required nested keys — the merge this function
     * exists for — did not compile. `tsc -b` checks this file, so the call
     * below is the regression guard; the assertion pins the runtime result.
     */
    it("accepts a nested partial over required nested keys", () => {
        const base: { a: number; nested: { x: number; y: number } } = {
            a: 1,
            nested: { x: 1, y: 2 },
        };
        expect(deepMerge(base, { nested: { y: 20 } })).toEqual({ a: 1, nested: { x: 1, y: 20 } });
    });
});

describe("isEmpty", () => {
    it("returns true for nullish values", () => {
        expect(isEmpty(null)).toBe(true);
        expect(isEmpty(undefined)).toBe(true);
    });

    it("returns true for empty strings, arrays and objects", () => {
        expect(isEmpty("")).toBe(true);
        expect(isEmpty([])).toBe(true);
        expect(isEmpty({})).toBe(true);
    });

    it("returns true for empty Map and Set", () => {
        expect(isEmpty(new Map())).toBe(true);
        expect(isEmpty(new Set())).toBe(true);
    });

    it("returns false for non-empty containers", () => {
        expect(isEmpty("x")).toBe(false);
        expect(isEmpty([1])).toBe(false);
        expect(isEmpty({ a: 1 })).toBe(false);
        expect(isEmpty(new Map([["a", 1]]))).toBe(false);
        expect(isEmpty(new Set([1]))).toBe(false);
    });

    it("returns false for numbers, booleans and dates", () => {
        expect(isEmpty(0)).toBe(false);
        expect(isEmpty(NaN)).toBe(false);
        expect(isEmpty(false)).toBe(false);
        expect(isEmpty(true)).toBe(false);
        expect(isEmpty(new Date())).toBe(false);
    });
});

describe("deepMerge — non-record operands", () => {
    it("replaces a primitive target with the source", () => {
        expect(deepMerge(1 as unknown as { a: number }, { a: 2 })).toEqual({ a: 2 });
    });

    it("keeps the target when the source is undefined", () => {
        expect(deepMerge({ a: 1 }, undefined as unknown as Partial<{ a: number }>)).toEqual({
            a: 1,
        });
    });

    it("replaces a record target with a primitive source", () => {
        expect(deepMerge({ a: 1 }, 5 as unknown as Partial<{ a: number }>)).toBe(5);
    });

    it("replaces arrays instead of merging them", () => {
        expect(deepMerge({ tags: ["a", "b"] }, { tags: ["c"] })).toEqual({ tags: ["c"] });
    });
});

describe("deepMerge — prototype keys", () => {
    it("never lets a parsed __proto__ key replace the result's prototype", () => {
        const source = JSON.parse('{"__proto__": {"isAdmin": true}, "name": "Ana"}') as Record<
            string,
            unknown
        >;
        const result = deepMerge<Record<string, unknown>>({ role: "user" }, source);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
        expect(result.isAdmin).toBeUndefined();
        expect(result).toEqual({ role: "user", name: "Ana" });
    });

    it("skips __proto__ in nested records too", () => {
        const source = JSON.parse('{"nested": {"__proto__": {"x": 1}, "y": 2}}') as Record<
            string,
            unknown
        >;
        const result = deepMerge<Record<string, unknown>>({ nested: { z: 3 } }, source);
        const nested = result.nested as Record<string, unknown>;
        expect(Object.getPrototypeOf(nested)).toBe(Object.prototype);
        expect(nested.x).toBeUndefined();
        expect(nested).toEqual({ z: 3, y: 2 });
    });

    it("skips constructor and prototype keys", () => {
        const source = JSON.parse('{"constructor": {"a": 1}, "prototype": {"b": 2}}') as Record<
            string,
            unknown
        >;
        const result = deepMerge<Record<string, unknown>>({}, source);
        expect(Object.keys(result)).toEqual([]);
        expect(result.constructor).toBe(Object);
    });
});
