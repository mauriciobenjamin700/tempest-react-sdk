import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tabs } from "./Tabs";
import type { TabItem } from "./Tabs";

const TAB_WIDTH = 100;

const MANAGEMENT: TabItem[] = [
    { id: "animals", label: "Animais", content: <p>Animais</p> },
    { id: "lots", label: "Lotes", content: <p>Lotes</p> },
    { id: "herds", label: "Rebanhos", content: <p>Rebanhos</p> },
    { id: "farms", label: "Propriedades", content: <p>Propriedades</p> },
    { id: "medicines", label: "Medicamentos", content: <p>Medicamentos</p> },
];

let listWidth = 250;

/**
 * jsdom has no layout, so the geometry the component reads is stubbed: every
 * tab is `TAB_WIDTH` wide and laid out in DOM order, the list is `listWidth`
 * wide and scrolls over the sum of its tabs.
 */
function stubLayout(): void {
    const proto = HTMLElement.prototype;
    vi.spyOn(proto, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute("role") !== "tab") return 0;
        return Array.from(this.parentElement!.children).indexOf(this) * TAB_WIDTH;
    });
    vi.spyOn(proto, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
        return this.getAttribute("role") === "tab" ? TAB_WIDTH : 0;
    });
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function (this: Element) {
        return this.getAttribute("role") === "tablist" ? listWidth : 0;
    });
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function (this: Element) {
        if (this.getAttribute("role") !== "tablist") return 0;
        return Math.max(listWidth, this.children.length * TAB_WIDTH);
    });
}

function Controlled({ initial }: { initial: string }) {
    const [tab, setTab] = useState(initial);
    return (
        <>
            <button type="button" onClick={() => setTab("animals")}>
                ir-animais
            </button>
            <button type="button" onClick={() => setTab("medicines")}>
                ir-medicamentos
            </button>
            <Tabs activeId={tab} onChange={setTab} items={MANAGEMENT} />
        </>
    );
}

describe("Tabs — overflowing list keeps the active tab visible (#819)", () => {
    beforeEach(() => {
        listWidth = 250;
        stubLayout();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("mounting on the last tab scrolls the list so the whole tab is visible", () => {
        render(<Controlled initial="medicines" />);
        const list = screen.getByRole("tablist");
        expect(list.scrollLeft).toBe(5 * TAB_WIDTH - listWidth);
    });

    it("an activeId changed from outside the tabs brings the new tab into view", () => {
        render(<Controlled initial="medicines" />);
        const list = screen.getByRole("tablist");
        fireEvent.click(screen.getByText("ir-animais"));
        expect(list.scrollLeft).toBe(0);
        fireEvent.click(screen.getByText("ir-medicamentos"));
        expect(list.scrollLeft).toBe(5 * TAB_WIDTH - listWidth);
    });

    it("leaves the scroll alone when the active tab is already fully visible", () => {
        render(<Controlled initial="lots" />);
        const list = screen.getByRole("tablist");
        expect(list.scrollLeft).toBe(0);
    });

    it("scrolls only the list, never the page, so a tab bar below the fold stays put", () => {
        const pageScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
        const original = Element.prototype.scrollIntoView;
        const intoView = vi.fn();
        Element.prototype.scrollIntoView = intoView;
        try {
            render(<Controlled initial="medicines" />);
            fireEvent.click(screen.getByText("ir-animais"));
            expect(pageScroll).not.toHaveBeenCalled();
            expect(intoView).not.toHaveBeenCalled();
        } finally {
            Element.prototype.scrollIntoView = original;
        }
    });

    it("fades only the edge that hides tabs, and follows the user's scroll", () => {
        render(<Controlled initial="animals" />);
        const list = screen.getByRole("tablist");
        expect(list).not.toHaveAttribute("data-overflow-start");
        expect(list).toHaveAttribute("data-overflow-end");

        list.scrollLeft = 100;
        fireEvent.scroll(list);
        expect(list).toHaveAttribute("data-overflow-start");
        expect(list).toHaveAttribute("data-overflow-end");

        list.scrollLeft = 5 * TAB_WIDTH - listWidth;
        fireEvent.scroll(list);
        expect(list).toHaveAttribute("data-overflow-start");
        expect(list).not.toHaveAttribute("data-overflow-end");
    });

    it("a list that fits neither scrolls nor fades", () => {
        listWidth = 800;
        render(<Controlled initial="medicines" />);
        const list = screen.getByRole("tablist");
        expect(list.scrollLeft).toBe(0);
        expect(list).not.toHaveAttribute("data-overflow-start");
        expect(list).not.toHaveAttribute("data-overflow-end");
    });

    it("re-reads the edges when the list resizes, e.g. on rotation", () => {
        let notify: () => void = () => undefined;
        class FakeResizeObserver {
            constructor(callback: () => void) {
                notify = callback;
            }
            observe(): void {}
            disconnect(): void {}
        }
        vi.stubGlobal("ResizeObserver", FakeResizeObserver);
        try {
            listWidth = 800;
            render(<Controlled initial="medicines" />);
            const list = screen.getByRole("tablist");
            expect(list).not.toHaveAttribute("data-overflow-start");

            listWidth = 250;
            act(() => notify());
            expect(list.scrollLeft).toBe(5 * TAB_WIDTH - listWidth);
            expect(list).toHaveAttribute("data-overflow-start");
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
