import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SessionSupersededError } from "@/http/errors";
import { ErrorState } from "./ErrorState";

describe("ErrorState", () => {
    it("renders defaults", () => {
        render(<ErrorState />);
        expect(screen.getByText(/Algo deu errado/i)).toBeInTheDocument();
    });

    it("fires onRetry when button clicked", async () => {
        const onRetry = vi.fn();
        render(<ErrorState onRetry={onRetry} retryLabel="Retry" />);
        await userEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(onRetry).toHaveBeenCalled();
    });

    it("renders nothing for an aborted request passed as error (#895)", () => {
        const { container } = render(
            <ErrorState
                error={new DOMException("Aborted", "AbortError")}
                description="Não foi possível carregar"
            />,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("renders nothing for a SessionSupersededError passed as error (#895)", () => {
        const { container } = render(<ErrorState error={new SessionSupersededError()} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("still renders for a real failure passed as error", () => {
        render(<ErrorState error={new Error("boom")} description="Não foi possível carregar" />);
        expect(screen.getByText("Não foi possível carregar")).toBeInTheDocument();
    });
});
