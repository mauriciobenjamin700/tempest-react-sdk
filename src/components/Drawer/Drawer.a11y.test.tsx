import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { Drawer } from "./Drawer";

describe("Drawer dialog name and heading (#947)", () => {
    it("names the dialog by its title, an h2", () => {
        render(
            <Drawer open onClose={vi.fn()} title="Filtros">
                corpo
            </Drawer>,
        );
        const dialog = screen.getByRole("dialog", { name: "Filtros" });
        const heading = screen.getByRole("heading", { level: 2, name: "Filtros" });
        expect(dialog).toHaveAttribute("aria-labelledby", heading.id);
        expect(dialog).not.toHaveAttribute("aria-label");
    });

    it("renders no empty heading when there is no title, only the close button", () => {
        render(
            <Drawer open onClose={vi.fn()} aria-label="Menu">
                corpo
            </Drawer>,
        );
        expect(screen.queryByRole("heading")).not.toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Menu" })).not.toHaveAttribute("aria-labelledby");
        expect(screen.getByRole("button")).toBeInTheDocument();
    });

    it("ignores aria-label when a title names the dialog", () => {
        render(
            <Drawer open onClose={vi.fn()} title="Filtros" aria-label="Outro">
                corpo
            </Drawer>,
        );
        expect(screen.getByRole("dialog", { name: "Filtros" })).not.toHaveAttribute("aria-label");
    });

    it.each([
        ["with a title", { title: "Filtros" }],
        ["without a title, named by aria-label", { "aria-label": "Menu" }],
    ])("passes axe over a page whose only heading is an h1, %s", async (_label, props) => {
        render(
            <>
                <h1>Pedidos</h1>
                <Drawer open onClose={vi.fn()} {...props}>
                    corpo
                </Drawer>
            </>,
        );
        const violations = await findA11yViolations(document.body);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
