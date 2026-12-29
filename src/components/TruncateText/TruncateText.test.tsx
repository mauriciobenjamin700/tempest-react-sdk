import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TruncateText } from "./TruncateText";

const LONG_TEXT = "A".repeat(400);

describe("TruncateText", () => {
    it("renders its children", () => {
        render(<TruncateText>Some long body of text</TruncateText>);
        expect(screen.getByText("Some long body of text")).toBeInTheDocument();
    });

    it("sets the line-clamp custom property", () => {
        const { container } = render(<TruncateText lines={3}>x</TruncateText>);
        const el = container.firstElementChild as HTMLElement;
        expect(el.style.getPropertyValue("--tempest-clamp-lines")).toBe("3");
    });

    it("does not render a toggle for short text even when expandable", () => {
        render(
            <TruncateText lines={2} expandable threshold={320}>
                Short description
            </TruncateText>,
        );
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("toggles between clamped and expanded states with aria-expanded", async () => {
        const user = userEvent.setup();
        render(
            <TruncateText lines={3} expandable>
                {LONG_TEXT}
            </TruncateText>,
        );

        const content = screen.getByText(LONG_TEXT);
        const button = screen.getByRole("button", { name: "Ler mais" });
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(button).toHaveAttribute("aria-controls", content.id);
        expect(content.className).toMatch(/clamp/);

        await user.click(button);
        expect(screen.getByRole("button", { name: "Mostrar menos" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        expect(content.className).not.toMatch(/clamp/);

        await user.click(screen.getByRole("button", { name: "Mostrar menos" }));
        expect(screen.getByRole("button", { name: "Ler mais" })).toHaveAttribute(
            "aria-expanded",
            "false",
        );
    });

    it("reads expand/collapse labels from I18nProvider and lets props override them", () => {
        const { rerender } = render(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <TruncateText lines={2} expandable defaultExpanded={false}>
                    {LONG_TEXT}
                </TruncateText>
            </I18nProvider>,
        );
        expect(screen.getByRole("button", { name: "Read more" })).toBeInTheDocument();

        rerender(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <TruncateText
                    lines={2}
                    expandable
                    expandLabel="Ler a descrição completa"
                    collapseLabel="Recolher"
                >
                    {LONG_TEXT}
                </TruncateText>
            </I18nProvider>,
        );
        expect(
            screen.getByRole("button", { name: "Ler a descrição completa" }),
        ).toBeInTheDocument();
    });

    it("supports controlled expansion via expanded and onExpandedChange", async () => {
        const user = userEvent.setup();
        const onExpandedChange = vi.fn();
        render(
            <TruncateText lines={2} expandable expanded={false} onExpandedChange={onExpandedChange}>
                {LONG_TEXT}
            </TruncateText>,
        );

        await user.click(screen.getByRole("button", { name: "Ler mais" }));
        expect(onExpandedChange).toHaveBeenCalledWith(true);
        expect(screen.getByRole("button", { name: "Ler mais" })).toHaveAttribute(
            "aria-expanded",
            "false",
        );
    });

    it("applies pre-line class when preserveLineBreaks is enabled", () => {
        const { container } = render(
            <TruncateText lines={3} preserveLineBreaks>
                {"Line 1\nLine 2"}
            </TruncateText>,
        );
        expect(container.firstElementChild?.className).toMatch(/preLine/);
    });
});
