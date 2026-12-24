import { describe, expect, it } from "vitest";

import { WebSocketOpenError } from "./errors";
import type { WebSocketOpenErrorCode } from "./errors";

describe("WebSocketOpenError", () => {
    it.each<WebSocketOpenErrorCode>([
        "websocket_closed",
        "websocket_rejected",
        "websocket_exhausted",
    ])("carries %s as code and message, under a literal name", (code) => {
        const cause = new Error("root");
        const error = new WebSocketOpenError(code, { cause });
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe("WebSocketOpenError");
        expect(error.code).toBe(code);
        expect(error.message).toBe(code);
        expect(error.cause).toBe(cause);
    });
});
