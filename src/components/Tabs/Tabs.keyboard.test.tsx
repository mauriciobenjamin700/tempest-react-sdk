import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { TabItem } from "./Tabs";
import { Tabs } from "./Tabs";

const items: TabItem[] = [
    { id: "a", label: "A", content: <p>panel-a</p> },
    { id: "b", label: "B", content: <p>panel-b</p>, disabled: true },
    { id: "c", label: "C", content: <p>panel-c</p> },
    { id: "d", label: "D", content: <p>panel-d</p> },
];

/**
 * Read which tab currently sits in the page's Tab order.
 *
 * @returns The names of the tabs with `tabIndex` 0.
 */
function tabbableNames(): string[] {
    return screen
        .getAllByRole("tab")
        .filter((tab) => tab.tabIndex === 0)
        .map((tab) => tab.textContent ?? "");
}

describe("Tabs keyboard (WAI-ARIA tabs pattern, #868)", () => {
    it("keeps only the active tab in the page's Tab order", async () => {
        render(
            <>
                <Tabs items={items} defaultId="c" />
                <button type="button">after</button>
            </>,
        );
        expect(tabbableNames()).toEqual(["C"]);
        await userEvent.tab();
        expect(screen.getByRole("tab", { name: "C" })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
    });

    it("moves to the next tab with ArrowRight, skipping disabled ones, and activates it", async () => {
        const onChange = vi.fn();
        render(<Tabs items={items} onChange={onChange} />);
        await userEvent.tab();
        await userEvent.keyboard("{ArrowRight}");
        expect(screen.getByRole("tab", { name: "C" })).toHaveFocus();
        expect(screen.getByRole("tab", { name: "C" })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByText("panel-c")).toBeInTheDocument();
        expect(onChange).toHaveBeenLastCalledWith("c");
        expect(tabbableNames()).toEqual(["C"]);
    });

    it("wraps from the last tab to the first and back", async () => {
        render(<Tabs items={items} defaultId="d" />);
        await userEvent.tab();
        await userEvent.keyboard("{ArrowRight}");
        expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
        await userEvent.keyboard("{ArrowLeft}");
        expect(screen.getByRole("tab", { name: "D" })).toHaveFocus();
        expect(screen.getByText("panel-d")).toBeInTheDocument();
    });

    it("skips a disabled tab moving left as well", async () => {
        render(<Tabs items={items} defaultId="c" />);
        await userEvent.tab();
        await userEvent.keyboard("{ArrowLeft}");
        expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
    });

    it("jumps to the first and last enabled tab with Home and End", async () => {
        const list: TabItem[] = [
            { id: "x", label: "X", content: <p>x</p>, disabled: true },
            ...items,
            { id: "z", label: "Z", content: <p>z</p>, disabled: true },
        ];
        render(<Tabs items={list} defaultId="c" />);
        await userEvent.tab();
        await userEvent.keyboard("{End}");
        expect(screen.getByRole("tab", { name: "D" })).toHaveFocus();
        await userEvent.keyboard("{Home}");
        expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
        expect(screen.getByText("panel-a")).toBeInTheDocument();
    });

    it("prevents the default scroll of the keys it handles, and only those", async () => {
        render(<Tabs items={items} />);
        await userEvent.tab();
        const tab = screen.getByRole("tab", { name: "A" });
        const arrow = new KeyboardEvent("keydown", {
            key: "ArrowRight",
            bubbles: true,
            cancelable: true,
        });
        tab.dispatchEvent(arrow);
        expect(arrow.defaultPrevented).toBe(true);
        const other = new KeyboardEvent("keydown", {
            key: "ArrowDown",
            bubbles: true,
            cancelable: true,
        });
        screen.getByRole("tab", { name: "C" }).dispatchEvent(other);
        expect(other.defaultPrevented).toBe(false);
    });

    it("ignores arrows with a modifier, leaving browser shortcuts alone", async () => {
        const onChange = vi.fn();
        render(<Tabs items={items} onChange={onChange} />);
        await userEvent.tab();
        await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
        expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("drives a controlled activeId through onChange", async () => {
        function Controlled() {
            const [id, setId] = useState("a");
            return <Tabs items={items} activeId={id} onChange={setId} />;
        }
        render(<Controlled />);
        await userEvent.tab();
        await userEvent.keyboard("{End}");
        expect(screen.getByText("panel-d")).toBeInTheDocument();
    });

    describe('activation="manual"', () => {
        it("moves focus without activating, so a URL-bound activeId does not navigate per keypress", async () => {
            const onChange = vi.fn();
            render(<Tabs items={items} activation="manual" onChange={onChange} />);
            await userEvent.tab();
            await userEvent.keyboard("{ArrowRight}{ArrowRight}");
            expect(screen.getByRole("tab", { name: "D" })).toHaveFocus();
            expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
            expect(screen.getByText("panel-a")).toBeInTheDocument();
            expect(onChange).not.toHaveBeenCalled();
            expect(tabbableNames()).toEqual(["D"]);
        });

        it("activates the focused tab on Enter and on Space", async () => {
            const onChange = vi.fn();
            render(<Tabs items={items} activation="manual" onChange={onChange} />);
            await userEvent.tab();
            await userEvent.keyboard("{ArrowRight}{Enter}");
            expect(screen.getByText("panel-c")).toBeInTheDocument();
            await userEvent.keyboard("{ArrowRight} ");
            expect(screen.getByText("panel-d")).toBeInTheDocument();
            expect(onChange.mock.calls).toEqual([["c"], ["d"]]);
        });

        it("returns the Tab stop to the active tab once focus leaves the list", async () => {
            render(
                <>
                    <Tabs items={items} activation="manual" />
                    <button type="button">after</button>
                </>,
            );
            await userEvent.tab();
            await userEvent.keyboard("{ArrowRight}");
            await userEvent.tab();
            expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
            expect(tabbableNames()).toEqual(["A"]);
            await userEvent.tab({ shift: true });
            expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
        });
    });
});
