import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { I18nProvider } from "@/i18n";
import { MaintenancePage } from "./MaintenancePage";

describe("MaintenancePage", () => {
    it("renders the pt-BR defaults with no actions when nothing is given", () => {
        render(<MaintenancePage />);
        expect(
            screen.getByRole("heading", { level: 1, name: "Em manutenção" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("formats until as dd/MM/yyyy HH:mm with no provider", () => {
        render(<MaintenancePage until={new Date(2026, 11, 21, 18, 30)} />);
        expect(screen.getByText("Previsão de retorno: 21/12/2026, 18:30")).toBeInTheDocument();
    });

    it("formats until in the provider's locale", () => {
        render(
            <I18nProvider locale="en-US" messages={{ "en-US": {} }}>
                <MaintenancePage until="2026-12-21T18:30:00" />
            </I18nProvider>,
        );
        expect(screen.getByText(/^Expected back: 12\/21\/26, 6:30\sPM$/)).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Under maintenance" })).toBeInTheDocument();
    });

    it("hides the return line for an invalid date", () => {
        render(<MaintenancePage until="not a date" />);
        expect(screen.queryByText(/Previsão de retorno/)).toBeNull();
    });

    it("calls onRetry and renders the status page as a new-tab link", () => {
        const onRetry = vi.fn();
        render(<MaintenancePage onRetry={onRetry} statusUrl="https://status.example.com" />);
        fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
        expect(onRetry).toHaveBeenCalledTimes(1);
        const link = screen.getByRole("link", { name: "Ver status do serviço" });
        expect(link).toHaveAttribute("href", "https://status.example.com");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link.getAttribute("rel")).toContain("noopener");
    });

    it("drops a status URL safeLinkUrl rejects", () => {
        render(<MaintenancePage statusUrl="javascript:alert(1)" statusLabel="Status" />);
        expect(screen.queryByRole("link", { name: "Status" })).toBeNull();
    });

    it("has no axe violations", async () => {
        const { container } = render(
            <MaintenancePage
                until={new Date(2026, 11, 21, 18, 30)}
                onRetry={() => {}}
                statusUrl="https://status.example.com"
            />,
        );
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
