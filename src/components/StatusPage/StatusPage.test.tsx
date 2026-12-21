import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppShell } from "../AppShell";
import { StatusPage } from "./StatusPage";

describe("StatusPage", () => {
    it("is the main landmark with an h1 and only the slots it was given", () => {
        const { container } = render(<StatusPage title="Sem conexão" />);
        expect(screen.getByRole("main")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1, name: "Sem conexão" })).toBeInTheDocument();
        expect(container.querySelector("p")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("renders icon, description, meta, actions and children", () => {
        render(
            <StatusPage
                icon={<svg data-testid="icon" />}
                title="T"
                description="D"
                meta="M"
                actions={<button type="button">A</button>}
            >
                <span>C</span>
            </StatusPage>,
        );
        expect(screen.getByTestId("icon").parentElement).toHaveAttribute("aria-hidden", "true");
        for (const text of ["D", "M", "C"]) expect(screen.getByText(text)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "A" })).toBeInTheDocument();
    });

    it("puts role=alert on the column so the root keeps its landmark", () => {
        render(<StatusPage title="Falhou" alert />);
        expect(screen.getByRole("alert")).toHaveTextContent("Falhou");
        expect(screen.getByRole("main")).not.toHaveAttribute("role");
    });

    it("honours headingLevel, as, tone and extra attributes", () => {
        render(<StatusPage title="X" headingLevel={2} as="div" tone="danger" data-testid="root" />);
        expect(screen.getByRole("heading", { level: 2, name: "X" })).toBeInTheDocument();
        expect(screen.queryByRole("main")).toBeNull();
        expect(screen.getByTestId("root")).toHaveAttribute("data-tone", "danger");
    });

    it("renders a div inside AppShell, keeping a single main", () => {
        render(
            <AppShell>
                <StatusPage title="X" />
            </AppShell>,
        );
        expect(screen.getAllByRole("main")).toHaveLength(1);
    });
});
