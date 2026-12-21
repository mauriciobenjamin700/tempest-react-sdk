import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { ErrorBoundary } from "@/error-boundary";
import type { ErrorBoundaryRenderProps } from "@/error-boundary";
import { TempestApiError } from "@/http/errors";
import { I18nProvider } from "@/i18n";
import { ErrorPage } from "./ErrorPage";

/**
 * Throw while `boom` is true — the child a boundary catches.
 *
 * @param props - Whether to throw.
 * @returns A marker once it stops throwing.
 */
function Boom({ boom }: { boom: () => boolean }) {
    if (boom()) throw new Error("kaboom");
    return <p>recovered</p>;
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("ErrorPage", () => {
    it("announces the content with role=alert inside the main landmark, with pt-BR defaults", () => {
        render(<ErrorPage error={new Error("x")} />);
        expect(screen.getByRole("main")).toBeInTheDocument();
        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent("Algo deu errado");
        expect(
            screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
        ).toBeInTheDocument();
    });

    it("keeps the error message and stack hidden by default", () => {
        const error = new Error("token=abc123 leaked");
        render(<ErrorPage error={error} />);
        expect(screen.queryByText(/token=abc123/)).toBeNull();
        expect(screen.queryByRole("button", { name: "Copiar detalhes" })).toBeNull();
    });

    it("plugs straight into ErrorBoundary as fallback={ErrorPage}, and retry calls reset", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        let boom = true;
        render(
            <ErrorBoundary fallback={ErrorPage}>
                <Boom boom={() => boom} />
            </ErrorBoundary>,
        );
        expect(screen.getByRole("alert")).toBeInTheDocument();
        boom = false;
        fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
        expect(screen.getByText("recovered")).toBeInTheDocument();
    });

    it("documents why it must stay hook-free: a hooked fallback passed the same way throws", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        function HookedPage({ error }: ErrorBoundaryRenderProps) {
            const [label] = useState<string>("hooked");
            return (
                <p>
                    {label} {error.message}
                </p>
            );
        }
        expect(() =>
            render(
                <ErrorBoundary fallback={HookedPage}>
                    <Boom boom={() => true} />
                </ErrorBoundary>,
            ),
        ).toThrow(/Invalid hook call/);
    });

    it("prefers onRetry over reset and renders the home action from onGoHome", () => {
        const reset = vi.fn();
        const onRetry = vi.fn();
        const onGoHome = vi.fn();
        render(<ErrorPage reset={reset} onRetry={onRetry} onGoHome={onGoHome} />);
        fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
        fireEvent.click(screen.getByRole("button", { name: "Voltar ao início" }));
        expect(onRetry).toHaveBeenCalledTimes(1);
        expect(reset).not.toHaveBeenCalled();
        expect(onGoHome).toHaveBeenCalledTimes(1);
    });

    it("renders homeHref as a plain link and drops one safeLinkUrl rejects", () => {
        const { unmount } = render(<ErrorPage homeHref="/" />);
        expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/");
        unmount();
        render(<ErrorPage homeHref="javascript:alert(1)" />);
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("renders no action row without a handler", () => {
        render(<ErrorPage />);
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("reads the status from an API error: 503 says unavailable, other 5xx say server error", () => {
        const { unmount } = render(
            <ErrorPage error={new TempestApiError({ status: 503, detail: "down" })} />,
        );
        expect(screen.getByRole("heading", { name: "Serviço indisponível" })).toBeInTheDocument();
        expect(screen.getByText("HTTP 503")).toBeInTheDocument();
        unmount();
        render(<ErrorPage error={new TempestApiError({ status: 500, detail: "boom" })} />);
        expect(screen.getByRole("heading", { name: "Erro no servidor" })).toBeInTheDocument();
    });

    it("lets the status prop win and never shows a network failure as HTTP 0", () => {
        const { unmount } = render(
            <ErrorPage status={502} error={new TempestApiError({ status: 503, detail: "x" })} />,
        );
        expect(screen.getByText("HTTP 502")).toBeInTheDocument();
        unmount();
        render(<ErrorPage error={new TempestApiError({ status: 0, detail: "offline" })} />);
        expect(screen.queryByText(/HTTP/)).toBeNull();
        expect(screen.getByRole("heading", { name: "Algo deu errado" })).toBeInTheDocument();
    });

    it("shows name, message and stack with showDetails and copies them", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        const error = new TypeError("bad input");
        error.stack = "TypeError: bad input\n    at render (app.tsx:1:1)";
        render(<ErrorPage error={error} showDetails />);
        expect(screen.getByText(/at render \(app\.tsx:1:1\)/)).toBeInTheDocument();
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Copiar detalhes" }));
        });
        expect(writeText).toHaveBeenCalledWith("TypeError: bad input\n    at render (app.tsx:1:1)");
        expect(screen.getByRole("button", { name: "Copiado!" })).toBeInTheDocument();
    });

    it("adds the name and message above a stack that does not start with them (Firefox, Safari)", () => {
        const error = new Error("boom");
        error.stack = "render@app.tsx:1:1";
        render(<ErrorPage error={error} showDetails />);
        expect(screen.getByText(/^Error: boom\s+render@app\.tsx:1:1$/)).toBeInTheDocument();
    });

    it("goes back to the copy label after the timeout, and stays put when the clipboard refuses", async () => {
        vi.useFakeTimers();
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText: vi.fn().mockResolvedValue(undefined) },
        });
        const { unmount } = render(
            <ErrorPage error={new Error("x")} showDetails copyLabel="Copiar" copiedLabel="Ok" />,
        );
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
        });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Ok" }));
        });
        act(() => {
            vi.advanceTimersByTime(2000);
        });
        expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
        });
        unmount();
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
        });
        render(<ErrorPage error={new Error("x")} showDetails />);
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Copiar detalhes" }));
        });
        expect(screen.getByRole("button", { name: "Copiar detalhes" })).toBeInTheDocument();
    });

    it("takes custom texts and hides the icon with icon={null}", () => {
        const { container } = render(
            <ErrorPage
                title="Ops"
                description="Falhou"
                retryLabel="De novo"
                icon={null}
                onRetry={() => {}}
            />,
        );
        expect(screen.getByRole("heading", { name: "Ops" })).toBeInTheDocument();
        expect(screen.getByText("Falhou")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "De novo" })).toBeInTheDocument();
        expect(container.querySelector("svg")).toBeNull();
    });

    it("speaks English under an en provider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }}>
                <ErrorPage
                    error={new TempestApiError({ status: 503, detail: "x" })}
                    reset={() => {}}
                />
            </I18nProvider>,
        );
        expect(screen.getByRole("heading", { name: "Service unavailable" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    });

    it("has no axe violations with details on", async () => {
        const { container } = render(
            <ErrorPage error={new Error("x")} showDetails reset={() => {}} homeHref="/" />,
        );
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
