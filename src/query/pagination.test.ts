import { describe, it, expect, expectTypeOf } from "vitest";

import type { RequestOptions } from "@/http";

import {
    emptyOffsetPage,
    isCursorPage,
    isOffsetPage,
    type CursorParams,
    type OffsetParams,
} from "./pagination";

/**
 * #769: the documented `queryFn: (params) => api.get(path, { params })` has to
 * compile. As interfaces, both param types lacked the implicit index signature
 * `RequestOptions["params"]` needs (TS2322); `tsc -b` checks this file, so the
 * assertion fails the typecheck if either goes back to an interface.
 */
describe("pagination params", () => {
    it("fit the api client's request params as they are", () => {
        expectTypeOf<OffsetParams>().toExtend<NonNullable<RequestOptions["params"]>>();
        expectTypeOf<CursorParams>().toExtend<NonNullable<RequestOptions["params"]>>();
    });
});

describe("pagination guards", () => {
    it("isOffsetPage matches the offset envelope", () => {
        expect(isOffsetPage({ items: [], total: 0, page: 1, size: 20, pages: 0 })).toBe(true);
        expect(isOffsetPage({ items: [], next_cursor: null, has_more: false, limit: 20 })).toBe(
            false,
        );
        expect(isOffsetPage(null)).toBe(false);
    });

    it("isCursorPage matches the cursor envelope", () => {
        expect(isCursorPage({ items: [], next_cursor: null, has_more: false, limit: 20 })).toBe(
            true,
        );
        expect(isCursorPage({ items: [], total: 0, page: 1, size: 20, pages: 0 })).toBe(false);
    });

    it("emptyOffsetPage builds a blank page", () => {
        expect(emptyOffsetPage(50)).toEqual({
            items: [],
            total: 0,
            page: 1,
            size: 50,
            pages: 0,
        });
    });
});
