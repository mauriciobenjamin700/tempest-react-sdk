import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import styles from "./Tabs.module.css";

export interface TabItem {
    id: string;
    label: ReactNode;
    content: ReactNode;
    disabled?: boolean;
}

export interface TabsProps {
    items: TabItem[];
    /** Initial active tab id. Defaults to the first non-disabled item. */
    defaultId?: string;
    /** Controlled active id. When provided, ignore internal state. */
    activeId?: string;
    onChange?: (id: string) => void;
    variant?: "underline" | "pill";
    className?: string;
}

/** Which edges of the tab list have tabs hidden past them. */
interface OverflowEdges {
    start: boolean;
    end: boolean;
}

/** Sub-pixel slack, so a fractional `scrollWidth` does not read as overflow. */
const EDGE_EPSILON = 1;

/**
 * Read which edges of a horizontally scrolling list hide content.
 *
 * @param list - The scrolling tab list.
 * @returns `start`/`end` true when tabs are hidden past that edge.
 */
function readEdges(list: HTMLElement): OverflowEdges {
    const maxScroll = list.scrollWidth - list.clientWidth;
    return {
        start: list.scrollLeft > EDGE_EPSILON,
        end: maxScroll - list.scrollLeft > EDGE_EPSILON,
    };
}

/**
 * Scroll the list horizontally, and only the list, until `tab` is fully visible.
 *
 * Not `scrollIntoView`: even with `block: "nearest"` it scrolls every scrollable
 * ancestor, so a programmatic `activeId` change on a tab bar below the fold would
 * jump the page to it (#819 asks for the page's vertical scroll to stay put). The
 * geometry is `offsetLeft`/`offsetWidth` — layout boxes, not the transformed box
 * `getBoundingClientRect` returns — measured against the list, which is the tabs'
 * offset parent (`position: relative`). The margin is the list's
 * `scroll-padding-inline`, the width of the edge fade, so the tab does not land
 * half-hidden under it. A tab already fully visible leaves `scrollLeft` alone.
 *
 * @param list - The scrolling tab list.
 * @param tab - The tab to reveal.
 */
function revealTab(list: HTMLElement, tab: HTMLElement): void {
    const margin = Number.parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    const left = tab.offsetLeft - margin;
    const right = tab.offsetLeft + tab.offsetWidth + margin;
    if (left < list.scrollLeft) list.scrollLeft = Math.max(0, left);
    else if (right > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = right - list.clientWidth;
    }
}

/**
 * Accessible tabs with an underline (default) or pill variant. Controlled via
 * `activeId` + `onChange` or uncontrolled via `defaultId`.
 *
 * When the tabs do not fit, the list scrolls horizontally inside itself (#819):
 *
 * - the active tab is scrolled into the visible part of the list on mount (a deep
 *   link like `?tab=medicines`) and whenever the active id changes, including an
 *   `activeId` set from elsewhere in the UI — horizontally only, the page never
 *   scrolls;
 * - an edge fade marks the side that has more tabs, and only that side: a list
 *   that fits has no fade, and a list scrolled to its start fades only the end;
 * - the root has `min-width: 0`, so inside a flex or grid parent it shrinks to the
 *   parent instead of growing to the tabs' width. Without it the list never
 *   overflowed at all — in a 308 px grid cell at 390 px the five tabs of the issue
 *   stretched the root to 522 px and the last one was clipped by an ancestor
 *   (measured in Chrome), so no amount of scrolling could reveal it.
 *
 * Edges are re-read on scroll and whenever the list or a tab resizes (font load,
 * rotation), which also re-reveals the active tab.
 */
export function Tabs({
    items,
    defaultId,
    activeId,
    onChange,
    variant = "underline",
    className,
}: TabsProps) {
    const firstEnabled = items.find((item) => !item.disabled);
    const [internal, setInternal] = useState<string | undefined>(defaultId ?? firstEnabled?.id);
    const [edges, setEdges] = useState<OverflowEdges>({ start: false, end: false });
    const listRef = useRef<HTMLDivElement>(null);

    const isControlled = activeId !== undefined;
    const current = isControlled ? activeId : internal;
    const active = items.find((item) => item.id === current) ?? firstEnabled;
    const activeKey = active?.id;

    const syncEdges = useCallback((): void => {
        const list = listRef.current;
        if (!list) return;
        const next = readEdges(list);
        setEdges((previous) =>
            previous.start === next.start && previous.end === next.end ? previous : next,
        );
    }, []);

    useLayoutEffect(() => {
        const list = listRef.current;
        if (!list) return;
        const reveal = (): void => {
            const tab = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
            if (tab) revealTab(list, tab);
            syncEdges();
        };
        reveal();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(reveal);
        observer.observe(list);
        for (const tab of Array.from(list.children)) observer.observe(tab);
        return () => observer.disconnect();
    }, [activeKey, items.length, syncEdges]);

    function activate(id: string): void {
        if (!isControlled) setInternal(id);
        onChange?.(id);
    }

    return (
        <div className={cn(styles.root, className)}>
            <div
                ref={listRef}
                role="tablist"
                className={cn(styles.tablist, variant === "pill" && styles.pill)}
                data-overflow-start={edges.start || undefined}
                data-overflow-end={edges.end || undefined}
                onScroll={syncEdges}
            >
                {items.map((item) => {
                    const isActive = item.id === activeKey;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-controls={`panel-${item.id}`}
                            id={`tab-${item.id}`}
                            disabled={item.disabled}
                            className={cn(styles.tab, isActive && styles.active)}
                            onClick={() => activate(item.id)}
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>
            {active && (
                <div
                    role="tabpanel"
                    id={`panel-${active.id}`}
                    aria-labelledby={`tab-${active.id}`}
                    className={styles.panel}
                >
                    {active.content}
                </div>
            )}
        </div>
    );
}
