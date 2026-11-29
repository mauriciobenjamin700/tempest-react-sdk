import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { AuthPage } from "../AuthPage";
import { Page } from "../Page";
import { AppShell } from "./AppShell";

/**
 * Render inside a router, since `AuthPage` renders a router `Link` for `back`.
 *
 * @param ui - The tree to render.
 * @returns The render result.
 */
function renderInRouter(ui: ReactNode): ReturnType<typeof render> {
    return render(<MemoryRouter>{ui}</MemoryRouter>);
}

beforeEach(() => {
    vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
            matches: false,
            media: query,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        })),
    );
});

afterEach(() => vi.unstubAllGlobals());

describe("AppShell keeps a single <main> (#856)", () => {
    it("Page inside AppShell renders a div, so the document has one main and axe passes", async () => {
        const { container } = renderInRouter(
            <AppShell>
                <Page title="Pedidos">Conteúdo</Page>
            </AppShell>,
        );
        expect(container.querySelectorAll("main")).toHaveLength(1);
        expect(screen.getByRole("heading", { level: 1, name: "Pedidos" })).toBeInTheDocument();
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });

    it("AuthPage inside AppShell renders a div too", async () => {
        const { container } = renderInRouter(
            <AppShell>
                <AuthPage title="Entrar">form</AuthPage>
            </AppShell>,
        );
        expect(container.querySelectorAll("main")).toHaveLength(1);
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });

    it("an app component that wraps Page is covered as well", () => {
        function OrdersScreen(): ReactNode {
            return <Page title="Pedidos">Conteúdo</Page>;
        }
        const { container } = renderInRouter(
            <AppShell>
                <OrdersScreen />
            </AppShell>,
        );
        expect(container.querySelectorAll("main")).toHaveLength(1);
    });

    it("an explicit as still wins inside AppShell", () => {
        const { container } = renderInRouter(
            <AppShell>
                <Page as="main" title="Pedidos" />
            </AppShell>,
        );
        expect(container.querySelectorAll("main")).toHaveLength(2);
    });
});

describe("Page and AuthPage outside AppShell stay the main landmark", () => {
    it("Page alone is the <main>", () => {
        renderInRouter(<Page title="Pedidos" />);
        expect(screen.getByRole("main")).toHaveClass(/page/);
    });

    it("Page as=div opts out under a layout that owns its own <main>", async () => {
        const { container } = renderInRouter(
            <main>
                <Page as="div" title="Pedidos">
                    Conteúdo
                </Page>
            </main>,
        );
        expect(container.querySelectorAll("main")).toHaveLength(1);
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });

    it("AuthPage alone is the <main>", () => {
        renderInRouter(<AuthPage title="Entrar" />);
        expect(screen.getByRole("main")).toBeInTheDocument();
    });
});
