import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useViaCEP } from "./use-viacep";

describe("useViaCEP network error", () => {
    it("a thrown fetch is 'unavailable' with the fixed message, not the engine's text", async () => {
        /**
         * Rewritten on purpose (#848): this test used to pin `error` to the raw
         * `"net down"` from the rejection. Raw messages are what made a ViaCEP 502
         * show `Unexpected token '<'…` to the user, so every failure now maps to
         * one of three fixed messages, and the reason lives in `errorCode`.
         */
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("net down")));
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("01310-100");
        });
        expect(result.current.error).toBe("Serviço de CEP indisponível. Tente novamente.");
        expect(result.current.error).not.toContain("net down");
        expect(result.current.errorCode).toBe("unavailable");
        vi.unstubAllGlobals();
    });

    it("reset() clears error/data", async () => {
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("invalid");
        });
        expect(result.current.error).toBeTruthy();
        act(() => result.current.reset());
        expect(result.current.error).toBeNull();
        expect(result.current.errorCode).toBeNull();
        expect(result.current.data).toBeNull();
    });
});
