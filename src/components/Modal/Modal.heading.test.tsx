import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { Page } from "@/components/Page";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { Modal } from "./Modal";

/**
 * The pages a dialog was measured over in issue #935. Under the old `h3` title
 * the first and the last failed `heading-order`: the `h1 → h3` jump.
 */
const PAGES_BEHIND: Array<[string, () => ReactNode]> = [
    ["a page whose only heading is an h1", () => <h1>Perfil</h1>],
    ["a page with no heading", () => <p>Sem título</p>],
    [
        "an AppShell with a titled Page",
        () => (
            <AppShell>
                <Page title="Painel">
                    <p>Conteúdo</p>
                </Page>
            </AppShell>
        ),
    ],
];

describe("Modal title heading level", () => {
    it("titles the dialog with an h2, the level of the APG modal dialog pattern", () => {
        render(
            <Modal open onClose={vi.fn()} title="Editar perfil">
                body
            </Modal>,
        );
        expect(
            screen.getByRole("heading", { level: 2, name: "Editar perfil" }),
        ).toBeInTheDocument();
    });

    it.each(PAGES_BEHIND)("passes axe heading-order opened over %s", async (_name, page) => {
        render(
            <>
                {page()}
                <Modal open onClose={vi.fn()} title="Sair da conta?">
                    <p>Você vai precisar entrar de novo.</p>
                </Modal>
            </>,
        );
        const violations = await findA11yViolations(document.body, {
            runOnly: ["heading-order"],
        });
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });

    it("lets a body heading continue at h3 under the title", async () => {
        render(
            <>
                <h1>Pedidos</h1>
                <Modal open onClose={vi.fn()} title="Editar pedido">
                    <h3>Itens</h3>
                </Modal>
            </>,
        );
        const violations = await findA11yViolations(document.body, {
            runOnly: ["heading-order"],
        });
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
