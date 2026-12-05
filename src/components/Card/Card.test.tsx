import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./Card";

describe("Card", () => {
    it("renders children", () => {
        render(<Card>content</Card>);
        expect(screen.getByText("content")).toBeInTheDocument();
    });

    it("renders title + actions when provided", () => {
        render(
            <Card title="t" actions={<span>a</span>}>
                body
            </Card>,
        );
        expect(screen.getByText("t")).toBeInTheDocument();
        expect(screen.getByText("a")).toBeInTheDocument();
        expect(screen.getByText("body")).toBeInTheDocument();
    });
});

describe("Card header — the title shares its row with the actions (#829)", () => {
    it("wraps a string title and the actions in their own flex items", () => {
        const { container } = render(
            <Card
                title="Ocorrências clínicas (1)"
                actions={
                    <>
                        <button type="button">Editar</button>
                        <button type="button">Adicionar</button>
                    </>
                }
            >
                body
            </Card>,
        );
        const header = container.querySelector("header") as HTMLElement;
        const [heading, actions] = Array.from(header.children);
        expect(header.children).toHaveLength(2);
        expect(heading.tagName).toBe("H3");
        expect(heading.className).toContain("heading");
        expect(actions.className).toContain("actions");
        expect(actions.querySelectorAll("button")).toHaveLength(2);
    });

    it("wraps a node title in the same flex item", () => {
        const { container } = render(
            <Card title={<h2>Seção</h2>} actions={<button type="button">Adicionar</button>}>
                body
            </Card>,
        );
        const heading = container.querySelector("header")?.firstElementChild as HTMLElement;
        expect(heading.className).toContain("heading");
        expect(heading.querySelector("h2")).toHaveTextContent("Seção");
    });

    it("renders no title slot for an actions-only header and no actions slot without actions", () => {
        const { container, rerender } = render(
            <Card actions={<button type="button">Adicionar</button>}>body</Card>,
        );
        expect(container.querySelector("header")?.children).toHaveLength(1);
        rerender(<Card title="Só título">body</Card>);
        expect(container.querySelector("header")?.children).toHaveLength(1);
        expect(container.querySelector("header h3")).toHaveTextContent("Só título");
    });
});
