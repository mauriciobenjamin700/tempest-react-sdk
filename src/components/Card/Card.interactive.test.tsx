import type { KeyboardEvent } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Card } from "./Card";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";

describe("Card — interactive is a keyboard-operable button (#772)", () => {
    it("announces an interactive card as a button", () => {
        render(<Card interactive>Abrir ficha</Card>);
        expect(screen.getByRole("button", { name: "Abrir ficha" })).toHaveAttribute(
            "tabindex",
            "0",
        );
    });

    it("keeps an explicit role and tabIndex from the consumer", () => {
        render(
            <Card interactive role="link" tabIndex={-1}>
                Abrir ficha
            </Card>,
        );
        const card = screen.getByRole("link", { name: "Abrir ficha" });
        expect(card).toHaveAttribute("tabindex", "-1");
    });

    it("leaves a non-interactive card without role or tab stop", () => {
        const { container } = render(<Card>texto</Card>);
        const card = container.firstChild as HTMLElement;
        expect(card).not.toHaveAttribute("role");
        expect(card).not.toHaveAttribute("tabindex");
    });

    it("activates onClick with Enter on keydown", () => {
        const onClick = vi.fn();
        render(
            <Card interactive onClick={onClick}>
                Abrir ficha
            </Card>,
        );
        fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("activates onClick with Space on keyup and stops the page from scrolling", () => {
        const onClick = vi.fn();
        render(
            <Card interactive onClick={onClick}>
                Abrir ficha
            </Card>,
        );
        const card = screen.getByRole("button");
        const scrolled = fireEvent.keyDown(card, { key: " " });
        expect(scrolled).toBe(false);
        expect(onClick).not.toHaveBeenCalled();
        fireEvent.keyUp(card, { key: " " });
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("does not activate when the key comes from a control nested inside", () => {
        const onClick = vi.fn();
        render(
            <Card interactive onClick={onClick}>
                <input aria-label="Nota" />
            </Card>,
        );
        const input = screen.getByRole("textbox", { name: "Nota" });
        fireEvent.keyDown(input, { key: "Enter" });
        fireEvent.keyUp(input, { key: " " });
        expect(onClick).not.toHaveBeenCalled();
    });

    it("runs the consumer's key handlers and honors preventDefault", () => {
        const onClick = vi.fn();
        const onKeyDown = vi.fn((event: KeyboardEvent<HTMLDivElement>) => event.preventDefault());
        const onKeyUp = vi.fn();
        render(
            <Card interactive onClick={onClick} onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
                Abrir ficha
            </Card>,
        );
        const card = screen.getByRole("button");
        fireEvent.keyDown(card, { key: "Enter" });
        fireEvent.keyUp(card, { key: " " });
        expect(onKeyDown).toHaveBeenCalledTimes(1);
        expect(onKeyUp).toHaveBeenCalledTimes(1);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("ignores other keys and keys on a non-interactive card", () => {
        const onClick = vi.fn();
        const { rerender } = render(
            <Card interactive onClick={onClick}>
                Abrir ficha
            </Card>,
        );
        fireEvent.keyDown(screen.getByRole("button"), { key: "a" });
        fireEvent.keyUp(screen.getByRole("button"), { key: "a" });
        rerender(<Card onClick={onClick}>Abrir ficha</Card>);
        fireEvent.keyDown(screen.getByText("Abrir ficha"), { key: "Enter" });
        expect(onClick).not.toHaveBeenCalled();
    });

    it("passes axe as an interactive card", async () => {
        const { container } = render(
            <Card interactive onClick={() => {}}>
                Abrir ficha
            </Card>,
        );
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
