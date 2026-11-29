import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { AppShell } from "../AppShell";
import { Page } from "../Page";
import { Footer } from "./Footer";
import type { FooterColumn } from "./Footer";

const COLUMNS: FooterColumn[] = [
    {
        title: "Produto",
        links: [
            { label: "Preços", href: "/precos" },
            { label: "Novidades", href: "/novidades" },
        ],
    },
    { title: "Empresa", links: [{ label: "Sobre", href: "/sobre" }] },
];

describe("Footer", () => {
    it("renders a <footer> that is the page's contentinfo landmark", () => {
        render(<Footer bottom={<small>© 2026 Tempest</small>} />);
        const landmark = screen.getByRole("contentinfo");
        expect(landmark.tagName).toBe("FOOTER");
        expect(landmark).toHaveTextContent("© 2026 Tempest");
    });

    it("turns each column into a <nav> named by its heading", () => {
        render(<Footer columns={COLUMNS} />);
        const produto = screen.getByRole("navigation", { name: "Produto" });
        const empresa = screen.getByRole("navigation", { name: "Empresa" });
        expect(within(produto).getByRole("heading", { level: 2 })).toHaveTextContent("Produto");
        expect(within(produto).getByRole("link", { name: "Preços" })).toHaveAttribute(
            "href",
            "/precos",
        );
        expect(within(empresa).getAllByRole("link")).toHaveLength(1);
    });

    it("renders brand, social, children and bottom slots", () => {
        render(
            <Footer
                brand={<strong>Tempest</strong>}
                social={<a href="https://github.com/x">GitHub</a>}
                bottom={<small>© 2026</small>}
            >
                <p>Livre</p>
            </Footer>,
        );
        expect(screen.getByText("Tempest")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "GitHub" })).toBeInTheDocument();
        expect(screen.getByText("Livre")).toBeInTheDocument();
        expect(screen.getByText("© 2026")).toBeInTheDocument();
    });

    it("renders no column wrapper or bottom row when those slots are empty", () => {
        const { container } = render(<Footer columns={[]} />);
        expect(container.querySelector("nav")).toBeNull();
        expect((container.firstElementChild as HTMLElement).childElementCount).toBe(0);
    });

    it("applies the tone class and border by default, like Navbar", () => {
        const { container } = render(<Footer />);
        const root = container.firstElementChild as HTMLElement;
        expect(root.className).toMatch(/surface/);
        expect(root.className).toMatch(/bordered/);
    });

    it("drops the border with bordered={false} and marks the inverse tone", () => {
        const { container } = render(<Footer tone="inverse" bordered={false} />);
        const root = container.firstElementChild as HTMLElement;
        expect(root.className).toMatch(/inverse/);
        expect(root.className).not.toMatch(/bordered/);
        expect(root).toHaveAttribute("data-tempest-tone", "inverse");
    });

    it("leaves data-tempest-tone off for the non-inverse tones", () => {
        const { container } = render(<Footer tone="primary" />);
        const root = container.firstElementChild as HTMLElement;
        expect(root.className).toMatch(/primary/);
        expect(root).not.toHaveAttribute("data-tempest-tone");
    });

    it("hands a plain click on a link to onSelect without letting the browser navigate", () => {
        const onSelect = vi.fn();
        render(
            <Footer
                columns={[{ title: "App", links: [{ label: "Ajuda", href: "/ajuda", onSelect }] }]}
            />,
        );
        const link = screen.getByRole("link", { name: "Ajuda" });
        const allowed = fireEvent.click(link);
        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(allowed).toBe(false);
    });

    it("leaves a ctrl-click to the browser and does not call onSelect", () => {
        const onSelect = vi.fn();
        render(
            <Footer
                columns={[{ title: "App", links: [{ label: "Ajuda", href: "/ajuda", onSelect }] }]}
            />,
        );
        const allowed = fireEvent.click(screen.getByRole("link", { name: "Ajuda" }), {
            ctrlKey: true,
        });
        expect(onSelect).not.toHaveBeenCalled();
        expect(allowed).toBe(true);
    });

    it("has no axe violations with every slot filled", async () => {
        const { baseElement } = render(
            <Footer
                brand={<strong>Tempest</strong>}
                columns={COLUMNS}
                social={<a href="https://github.com/x">GitHub</a>}
                bottom={<small>© 2026 Tempest</small>}
            />,
        );
        const violations = await findA11yViolations(baseElement);
        expect(formatA11yViolations(violations)).toBe("");
    });

    it("pads its bottom edge by the safe-area inset", () => {
        const css = readFileSync(join(__dirname, "Footer.module.css"), "utf8");
        expect(css).toMatch(/padding-bottom:\s*max\([^;]*env\(safe-area-inset-bottom/);
    });
});

describe("Footer inside AppShell", () => {
    it("yields exactly one contentinfo and no <footer> nested in a <footer>", async () => {
        const { container, baseElement } = render(
            <AppShell footer={<Footer columns={COLUMNS} bottom={<small>© 2026</small>} />}>
                <Page title="Início" />
            </AppShell>,
        );
        expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
        expect(container.querySelector("footer footer")).toBeNull();
        expect(screen.getByRole("contentinfo")).toHaveTextContent("© 2026");
        const violations = await findA11yViolations(baseElement);
        expect(formatA11yViolations(violations)).toBe("");
    });

    it("keeps the landmark when AppShell gets plain content instead of a Footer", () => {
        render(
            <AppShell footer={<small>© 2026 Tempest</small>}>
                <p>Conteúdo</p>
            </AppShell>,
        );
        expect(screen.getByRole("contentinfo")).toHaveTextContent("© 2026 Tempest");
    });

    it("applies the Footer's tone to the inner root it renders as a <div>", () => {
        render(
            <AppShell footer={<Footer tone="primary" bottom={<small>© 2026</small>} />}>
                <p>Conteúdo</p>
            </AppShell>,
        );
        const inner = screen.getByRole("contentinfo").firstElementChild as HTMLElement;
        expect(inner.tagName).toBe("DIV");
        expect(inner.className).toMatch(/primary/);
    });
});
