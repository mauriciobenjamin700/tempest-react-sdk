import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MegaMenu, type MegaMenuItem } from "./MegaMenu";

const ITEMS: MegaMenuItem[] = [
    {
        id: "electronics",
        label: "Eletrônicos",
        href: "/c/electronics",
        count: 12,
        children: [
            {
                id: "phones",
                label: "Telemóveis",
                href: "/c/phones",
                image: "/img/phones.png",
                count: 8,
            },
            {
                id: "audio",
                label: "Áudio",
                href: "/c/audio",
                image: "/img/audio.png",
                count: 4,
            },
        ],
    },
    {
        id: "home",
        label: "Casa",
        href: "/c/home",
        count: 5,
        children: [
            {
                id: "lighting",
                label: "Iluminação",
                href: "/c/lighting",
                image: "/img/lighting.png",
            },
        ],
    },
];

describe("MegaMenu", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("renders a native details/summary trigger and closes on resetKey change", () => {
        const { container, rerender } = render(
            <MegaMenu triggerLabel="Categorias" items={ITEMS} resetKey="/a" />,
        );
        const details = container.querySelector("details") as HTMLDetailsElement;
        expect(details).not.toBeNull();
        expect(details.open).toBe(false);

        details.open = true;
        fireEvent(details, new Event("toggle"));
        expect(details.open).toBe(true);

        rerender(<MegaMenu triggerLabel="Categorias" items={ITEMS} resetKey="/b" />);
        expect(details.open).toBe(false);
    });

    it("switches active group after hoverIntentMs and cancels on mouseLeave", () => {
        vi.useFakeTimers();
        const { container } = render(
            <MegaMenu triggerLabel="Categorias" items={ITEMS} hoverIntentMs={90} />,
        );
        const details = container.querySelector("details") as HTMLDetailsElement;
        details.open = true;
        fireEvent(details, new Event("toggle"));

        const homeLink = screen.getAllByRole("link", { name: /Casa/ })[0];
        const subitems = (): HTMLElement => screen.getByRole("list", { name: "Subcategorias" });
        fireEvent.mouseEnter(homeLink);
        act(() => {
            vi.advanceTimersByTime(50);
        });
        expect(within(subitems()).getByText("Telemóveis")).toBeInTheDocument();

        fireEvent.mouseLeave(homeLink);
        act(() => {
            vi.advanceTimersByTime(100);
        });
        expect(within(subitems()).getByText("Telemóveis")).toBeInTheDocument();

        fireEvent.mouseEnter(homeLink);
        act(() => {
            vi.advanceTimersByTime(95);
        });
        expect(within(subitems()).getByText("Iluminação")).toBeInTheDocument();
    });

    it("guards against missing ResizeObserver and preloads images once on first open", () => {
        const created: string[] = [];
        class FakeImage {
            set src(value: string) {
                created.push(value);
            }
        }
        vi.stubGlobal("ResizeObserver", undefined);
        vi.stubGlobal("Image", FakeImage);

        const { container } = render(
            <MegaMenu triggerLabel="Categorias" items={ITEMS} preloadImages />,
        );
        const details = container.querySelector("details") as HTMLDetailsElement;
        expect(created).toEqual([]);

        details.open = true;
        fireEvent(details, new Event("toggle"));
        expect(created).toEqual(["/img/phones.png", "/img/audio.png", "/img/lighting.png"]);

        details.open = false;
        fireEvent(details, new Event("toggle"));
        details.open = true;
        fireEvent(details, new Event("toggle"));
        expect(created).toHaveLength(3);
    });

    it("renders mobile Accordion fallback and closes on Escape or outside click", () => {
        const { container } = render(
            <div>
                <MegaMenu triggerLabel="Categorias" items={ITEMS} />
                <button type="button">Fora</button>
            </div>,
        );
        const details = container.querySelector("details") as HTMLDetailsElement;
        details.open = true;
        fireEvent(details, new Event("toggle"));

        expect(screen.getAllByRole("button", { name: "Eletrônicos" }).length).toBeGreaterThan(0);
        fireEvent.keyDown(document, { key: "Escape" });
        expect(details.open).toBe(false);

        details.open = true;
        fireEvent(details, new Event("toggle"));
        fireEvent.mouseDown(screen.getByRole("button", { name: "Fora" }));
        expect(details.open).toBe(false);
    });
});
