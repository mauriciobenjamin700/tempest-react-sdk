import { describe, expect, it } from "vitest";

import { enableDevtools } from "./devtools.mjs";

describe("enableDevtools", () => {
    it("fails loudly when the config has no createViteConfig call to extend", () => {
        expect(() => enableDevtools("export default {};")).toThrow(/cannot add devtools/);
    });
});
