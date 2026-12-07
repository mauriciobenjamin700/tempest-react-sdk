import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { withSession } from "../auth/with-session";
import { I18nProvider } from "../i18n/I18nProvider";
import { describeApiError } from "./describe-api-error";
import { SessionSupersededError, TempestApiError, isAbortLikeError } from "./errors";
import { ResumableUploadSupersededError } from "./resumable-upload";
import { useDescribeApiError } from "./use-describe-api-error";

/**
 * Every value the SDK raises for "called off, not failed" (#895).
 *
 * Measured on `main` before the fix, `describeApiError(error, "Falhou")` and
 * the hook returned `"Falhou"` for all of them, and the offline sentence for
 * all of them while `navigator.onLine` was `false`.
 */
const ABORTS: ReadonlyArray<readonly [string, unknown]> = [
    ["SessionSupersededError", new SessionSupersededError()],
    ["ResumableUploadSupersededError (principal)", new ResumableUploadSupersededError("principal")],
    ["ResumableUploadSupersededError (cleared)", new ResumableUploadSupersededError("cleared")],
    ["DOMException AbortError", new DOMException("Aborted", "AbortError")],
    ["AbortSignal.abort().reason", AbortSignal.abort().reason],
];

/** Values that are failures and must keep their sentence. */
const FAILURES: ReadonlyArray<readonly [string, unknown]> = [
    ["DOMException TimeoutError", new DOMException("Timed out", "TimeoutError")],
    ["TypeError", new TypeError("Failed to fetch")],
    ["TempestApiError", new TempestApiError({ status: 500, detail: "" })],
    ["string AbortError", "AbortError"],
    ["null", null],
];

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("isAbortLikeError", () => {
    it.each(ABORTS)("recognises %s as an abort", (_name, error) => {
        expect(isAbortLikeError(error)).toBe(true);
    });

    it.each(FAILURES)("does not treat %s as an abort", (_name, error) => {
        expect(isAbortLikeError(error)).toBe(false);
    });

    it("recognises an error from a second copy of the SDK, by name", () => {
        const copy = new Error("A sessão mudou antes de a operação terminar.");
        copy.name = "SessionSupersededError";
        expect(isAbortLikeError(copy)).toBe(true);
    });

    it("recognises what withSession rejects with when the session moved", async () => {
        let key: string | null = "a";
        const bound = withSession({ sessionKey: () => key }, async (): Promise<number> => {
            key = "b";
            return 1;
        });
        const error: unknown = await bound().catch((reason: unknown) => reason);
        expect(isAbortLikeError(error)).toBe(true);
    });
});

describe("describeApiError — an abort has nothing to show", () => {
    it.each(ABORTS)("returns an empty string for %s", (_name, error) => {
        expect(describeApiError(error, "Falhou")).toBe("");
    });

    it.each(ABORTS)("returns an empty string for %s even while offline", (_name, error) => {
        vi.stubGlobal("navigator", { onLine: false });
        expect(describeApiError(error, "Falhou")).toBe("");
    });

    it("keeps the fallback for a TimeoutError, which is a failure", () => {
        expect(describeApiError(new DOMException("t", "TimeoutError"), "Falhou")).toBe("Falhou");
    });
});

describe("useDescribeApiError — an abort has nothing to show", () => {
    it.each(ABORTS)("returns an empty string for %s without a provider", (_name, error) => {
        const { result } = renderHook(() => useDescribeApiError());
        expect(result.current(error, "Falhou")).toBe("");
    });

    it("returns an empty string under an I18nProvider too", () => {
        const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
            <I18nProvider locale="en" messages={{}} storageKey={null}>
                {children}
            </I18nProvider>
        );
        const { result } = renderHook(() => useDescribeApiError(), { wrapper });
        expect(result.current(new SessionSupersededError(), "Failed")).toBe("");
        expect(result.current(new Error("boom"), "Failed")).toBe("Failed");
    });
});
