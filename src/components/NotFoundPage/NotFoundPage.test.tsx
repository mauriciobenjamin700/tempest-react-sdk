import { fireEvent, render, screen } from "@testing-library/react";
import {
    MemoryRouter,
    Route,
    RouterProvider,
    Routes,
    createMemoryRouter,
    useNavigate,
} from "react-router";
import { describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { I18nProvider } from "@/i18n";
import { AppShell } from "../AppShell";
import { NotFoundPage } from "./NotFoundPage";

/**
 * Render the page as the `*` route of a memory router, with a home route beside it.
 *
 * @param entries - The history the router starts with; the last one is current.
 * @param page - The page element.
 * @returns The render result.
 */
function renderRouted(entries: string[], page = <NotFoundPage />) {
    return render(
        <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
            <Routes>
                <Route path="/" element={<p>home route</p>} />
                <Route path="/pedidos" element={<p>orders route</p>} />
                <Route path="*" element={page} />
            </Routes>
        </MemoryRouter>,
    );
}

describe("NotFoundPage", () => {
    it("is the main landmark with the title as h1 and pt-BR defaults", () => {
        renderRouted(["/nao-existe"]);
        expect(screen.getByRole("main")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 1, name: "Página não encontrada" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("O endereço solicitado não existe ou foi movido."),
        ).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/");
    });

    it("goes home through the router without a page load", () => {
        renderRouted(["/nao-existe"]);
        const link = screen.getByRole("link", { name: "Voltar ao início" });
        const notPrevented = fireEvent.click(link);
        expect(notPrevented).toBe(false);
        expect(screen.getByText("home route")).toBeInTheDocument();
    });

    it("replaces the broken entry, as router.replace does on native", () => {
        const router = createMemoryRouter(
            [
                { path: "/", element: <p>home route</p> },
                { path: "*", element: <NotFoundPage /> },
            ],
            { initialEntries: ["/nao-existe"] },
        );
        render(<RouterProvider router={router} />);
        fireEvent.click(screen.getByRole("link", { name: "Voltar ao início" }));
        expect(router.state.location.pathname).toBe("/");
        expect(router.state.historyAction).toBe("REPLACE");
    });

    it("hides Voltar on a deep link that landed on the 404", () => {
        renderRouted(["/nao-existe"]);
        expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    });

    it("shows Voltar when the router has an in-app entry and navigates back", () => {
        render(
            <MemoryRouter initialEntries={["/pedidos"]}>
                <Routes>
                    <Route path="/pedidos" element={<a href="/x">orders route</a>} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
                <NavigateTo path="/nao-existe" />
            </MemoryRouter>,
        );
        fireEvent.click(screen.getByRole("button", { name: "go" }));
        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
        expect(screen.getByText("orders route")).toBeInTheDocument();
    });

    it("shows the requested path only with showPath", () => {
        const { unmount } = renderRouted(["/pedidos/42/editar"]);
        expect(screen.queryByText("/pedidos/42/editar")).toBeNull();
        unmount();
        renderRouted(["/pedidos/42/editar"], <NotFoundPage showPath />);
        expect(screen.getByText("/pedidos/42/editar").tagName).toBe("CODE");
        expect(screen.getByText("Endereço")).toBeInTheDocument();
    });

    it("takes custom texts, path, and handlers that replace the navigation", () => {
        const onGoHome = vi.fn();
        const onGoBack = vi.fn();
        renderRouted(
            ["/x"],
            <NotFoundPage
                title="Sumiu"
                description="Nada aqui"
                homeLabel="Início"
                backLabel="Anterior"
                path="/custom"
                showPath
                onGoHome={onGoHome}
                onGoBack={onGoBack}
            />,
        );
        expect(screen.getByRole("heading", { level: 1, name: "Sumiu" })).toBeInTheDocument();
        expect(screen.getByText("/custom")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Início" }));
        fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
        expect(onGoHome).toHaveBeenCalledTimes(1);
        expect(onGoBack).toHaveBeenCalledTimes(1);
    });

    it("drops Voltar with showBack={false} even with onGoBack", () => {
        renderRouted(["/x"], <NotFoundPage showBack={false} onGoBack={() => {}} />);
        expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    });

    it("hides the home action for a destination safeLinkUrl rejects", () => {
        renderRouted(["/x"], <NotFoundPage homeHref="javascript:alert(1)" />);
        expect(screen.queryByRole("link", { name: "Voltar ao início" })).toBeNull();
    });

    it("works outside a router with a plain link, the document path and history.back", () => {
        window.history.pushState({}, "", "/fora/do/router");
        const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
        render(<NotFoundPage showPath homeHref="/inicio" />);
        expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute(
            "href",
            "/inicio",
        );
        expect(screen.getByText("/fora/do/router")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
        expect(back).toHaveBeenCalledTimes(1);
        back.mockRestore();
        window.history.pushState({}, "", "/");
    });

    it("speaks English under an en provider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }}>
                <MemoryRouter>
                    <NotFoundPage />
                </MemoryRouter>
            </I18nProvider>,
        );
        expect(
            screen.getByRole("heading", { level: 1, name: "Page not found" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to home" })).toBeInTheDocument();
    });

    it("renders a div inside AppShell, keeping a single main landmark", () => {
        render(
            <MemoryRouter>
                <AppShell>
                    <NotFoundPage />
                </AppShell>
            </MemoryRouter>,
        );
        expect(screen.getAllByRole("main")).toHaveLength(1);
    });

    it("has no axe violations", async () => {
        const { container } = renderRouted(["/x"], <NotFoundPage showPath />);
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});

/**
 * A button that pushes a path, to build in-app history inside a test.
 *
 * @param props - The path to go to.
 * @returns The button.
 */
function NavigateTo({ path }: { path: string }) {
    const navigate = useNavigate();
    return (
        <button type="button" onClick={() => void navigate(path)}>
            go
        </button>
    );
}
