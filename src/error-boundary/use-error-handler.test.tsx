import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import { useErrorHandler } from "./use-error-handler";
import { SessionSupersededError } from "../http/errors";

function Trigger() {
    const throwError = useErrorHandler();
    return <button onClick={() => throwError(new Error("async"))}>boom</button>;
}

describe("useErrorHandler", () => {
    it("re-throws into the nearest ErrorBoundary", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
        render(
            <ErrorBoundary fallback={<span>caught</span>}>
                <Trigger />
            </ErrorBoundary>,
        );
        await userEvent.click(screen.getByRole("button", { name: "boom" }));
        expect(screen.getByText("caught")).toBeInTheDocument();
        spy.mockRestore();
    });

    it("drops an abort instead of escalating it to the boundary (#895)", async () => {
        function Aborting() {
            const throwError = useErrorHandler();
            return <button onClick={() => throwError(new SessionSupersededError())}>abort</button>;
        }
        render(
            <ErrorBoundary fallback={<span>caught</span>}>
                <Aborting />
            </ErrorBoundary>,
        );
        await userEvent.click(screen.getByRole("button", { name: "abort" }));
        expect(screen.queryByText("caught")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "abort" })).toBeInTheDocument();
    });
});
