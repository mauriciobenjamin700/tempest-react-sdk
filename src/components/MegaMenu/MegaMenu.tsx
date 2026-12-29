/**
 * @tempest-limits file-lines, function-lines, props-count — MegaMenu coordinates
 * progressive-enhanced `<details>` disclosure, hover-intent group switching,
 * ResizeObserver indicator tracking, optional image preloading, and a mobile
 * Accordion fallback inside one cohesive component.
 */
import { ChevronDown } from "lucide-react";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent as ReactMouseEvent,
    type ReactNode,
    type SyntheticEvent,
} from "react";
import { Accordion, type AccordionItem } from "@/components/Accordion";
import { MEGA_MENU_MESSAGES } from "@/i18n/messages/mega-menu";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import { routeLinkClick } from "@/utils/link-click";
import { vettedHref } from "@/utils/safe-url";
import styles from "./MegaMenu.module.css";

/** One node in the two-column {@link MegaMenu} tree. */
export interface MegaMenuItem {
    /** Stable identifier for the group or subitem. */
    id: string;
    /** Visible label. */
    label: string;
    /** Optional destination URL (validated against safe URL schemes). */
    href?: string;
    /** Optional thumbnail URL shown for subitems and preloaded when enabled. */
    image?: string;
    /** Optional alt text for `image`. Defaults to empty string (decorative). */
    imageAlt?: string;
    /** Optional item counter rendered with `tabular-nums`. */
    count?: number;
    /** Nested entries displayed in the right-hand grid on desktop and inside the accordion on mobile. */
    children?: readonly MegaMenuItem[];
    /** Invoked when the entry is selected. */
    onSelect?: (item: MegaMenuItem) => void;
}

export interface MegaMenuProps {
    /** Visible content of the native `<summary>` trigger. */
    triggerLabel: ReactNode;
    /** Top-level menu groups and their nested subitems. */
    items: readonly MegaMenuItem[];
    /** Delay in milliseconds before hovering a group switches the active panel. Default `90`. */
    hoverIntentMs?: number;
    /** Preload unique item images once when the menu opens for the first time. Default `false`. */
    preloadImages?: boolean;
    /** Changing this value (e.g. `pathname + search`) closes the `<details>` element. */
    resetKey?: string | number;
    /** Called when a leaf or group item is selected. */
    onSelect?: (item: MegaMenuItem) => void;
    /** Override for the group `viewAll` link label. */
    viewAllLabel?: (label: string) => string;
    /** Accessible label for the `<nav>` landmark wrapping the menu panel. */
    ariaLabel?: string;
    className?: string;
}

interface IndicatorRect {
    top: number;
    height: number;
    visible: boolean;
}

function collectImageUrls(items: readonly MegaMenuItem[]): string[] {
    const urls = new Set<string>();
    const visit = (nodes: readonly MegaMenuItem[]): void => {
        for (const node of nodes) {
            if (node.image) urls.add(node.image);
            if (node.children) visit(node.children);
        }
    };
    visit(items);
    return Array.from(urls);
}

/**
 * Progressive-enhanced two-column mega menu built on native `<details>`/`<summary>`.
 *
 * Opens and closes without JavaScript via `<details>`, avoids accidental diagonal
 * switches on desktop with a configurable `hoverIntentMs` delay, tracks the active
 * group with a `ResizeObserver`-measured side indicator (guarded when unavailable),
 * optionally preloads subgroup images on first open, and falls back to `Accordion`
 * inside a `dvh`-bounded panel on narrow viewports.
 *
 * Avoid placing `MegaMenu` inside an ancestor with `overflow-x: auto`, because CSS
 * implicitly sets `overflow-y: auto` and clips the floating panel.
 */
export function MegaMenu({
    triggerLabel,
    items,
    hoverIntentMs = 90,
    preloadImages = false,
    resetKey,
    onSelect,
    viewAllLabel,
    ariaLabel,
    className,
}: MegaMenuProps) {
    const text = useTempestText(MEGA_MENU_MESSAGES);
    const detailsRef = useRef<HTMLDetailsElement>(null);
    const groupsRef = useRef<HTMLDivElement>(null);
    const groupNodesRef = useRef<Map<string, HTMLElement>>(new Map());
    const hoverTimerRef = useRef<number | null>(null);
    const preloadedRef = useRef<boolean>(false);
    const mountedResetKeyRef = useRef<string | number | undefined>(resetKey);

    const [open, setOpen] = useState<boolean>(false);
    const [activeId, setActiveId] = useState<string>(() => items[0]?.id ?? "");
    const [indicator, setIndicator] = useState<IndicatorRect>({
        top: 0,
        height: 0,
        visible: false,
    });

    const resolvedActiveId = useMemo<string>(() => {
        if (items.some((item) => item.id === activeId)) return activeId;
        return items[0]?.id ?? "";
    }, [items, activeId]);

    const activeGroup = items.find((item) => item.id === resolvedActiveId) ?? null;

    const clearHoverTimer = useCallback((): void => {
        if (hoverTimerRef.current !== null) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
    }, []);

    const closeMenu = useCallback((): void => {
        clearHoverTimer();
        if (detailsRef.current) detailsRef.current.open = false;
        setOpen(false);
    }, [clearHoverTimer]);

    useEffect(() => clearHoverTimer, [clearHoverTimer]);

    useEffect(() => {
        if (mountedResetKeyRef.current === resetKey) return;
        mountedResetKeyRef.current = resetKey;
        closeMenu();
    }, [resetKey, closeMenu]);

    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.key === "Escape") closeMenu();
        };
        const handlePointerDown = (event: MouseEvent): void => {
            const root = detailsRef.current;
            if (!root || root.contains(event.target as Node)) return;
            closeMenu();
        };
        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("mousedown", handlePointerDown);
        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener("mousedown", handlePointerDown);
        };
    }, [open, closeMenu]);

    useEffect(() => {
        if (!open || !preloadImages || preloadedRef.current) return;
        if (typeof Image === "undefined") return;
        preloadedRef.current = true;
        for (const url of collectImageUrls(items)) {
            const img = new Image();
            img.src = url;
        }
    }, [open, preloadImages, items]);

    const measureIndicator = useCallback((): void => {
        const container = groupsRef.current;
        const activeNode = groupNodesRef.current.get(resolvedActiveId);
        if (!container || !activeNode) {
            setIndicator((prev) => (prev.visible ? { top: 0, height: 0, visible: false } : prev));
            return;
        }
        const top = activeNode.offsetTop;
        const height = activeNode.offsetHeight;
        setIndicator({ top, height, visible: height > 0 });
    }, [resolvedActiveId]);

    useEffect(() => {
        if (!open) return;
        measureIndicator();
        if (typeof ResizeObserver === "undefined") return;
        const container = groupsRef.current;
        const activeNode = groupNodesRef.current.get(resolvedActiveId);
        const observer = new ResizeObserver(measureIndicator);
        if (container) observer.observe(container);
        if (activeNode) observer.observe(activeNode);
        return () => observer.disconnect();
    }, [open, resolvedActiveId, measureIndicator]);

    const handleToggle = (event: SyntheticEvent<HTMLDetailsElement>): void => {
        setOpen(event.currentTarget.open);
    };

    const scheduleActive = (id: string): void => {
        clearHoverTimer();
        if (hoverIntentMs <= 0) {
            setActiveId(id);
            return;
        }
        hoverTimerRef.current = window.setTimeout(() => {
            hoverTimerRef.current = null;
            setActiveId(id);
        }, hoverIntentMs);
    };

    const activateImmediately = (id: string): void => {
        clearHoverTimer();
        setActiveId(id);
    };

    const handleAnchorClick = (
        event: ReactMouseEvent<HTMLAnchorElement>,
        item: MegaMenuItem,
    ): void => {
        const handler = item.onSelect ?? onSelect;
        if (handler) {
            routeLinkClick(event, () => {
                handler(item);
                closeMenu();
            });
            return;
        }
        closeMenu();
    };

    const handleButtonClick = (item: MegaMenuItem): void => {
        const handler = item.onSelect ?? onSelect;
        if (handler) {
            handler(item);
            closeMenu();
        }
    };

    const renderLeaf = (child: MegaMenuItem): ReactNode => {
        const safeHref = vettedHref(child.href);
        const content = (
            <>
                {child.image && (
                    <img
                        src={child.image}
                        alt={child.imageAlt ?? ""}
                        className={styles.childImage}
                    />
                )}
                <span className={styles.childMeta}>
                    <span className={styles.childLabel}>{child.label}</span>
                    {child.count !== undefined && (
                        <span className={styles.count}>{child.count}</span>
                    )}
                </span>
            </>
        );
        if (safeHref) {
            return (
                <a
                    href={safeHref}
                    className={styles.childItem}
                    onClick={(event) => handleAnchorClick(event, child)}
                >
                    {content}
                </a>
            );
        }
        return (
            <button
                type="button"
                className={styles.childItem}
                onClick={() => handleButtonClick(child)}
            >
                {content}
            </button>
        );
    };

    const formatViewAll = (label: string): string =>
        viewAllLabel ? viewAllLabel(label) : text.t("tempest.megaMenu.viewAll", { label });

    const accordionItems: AccordionItem[] = items.map((item) => {
        const safeHref = vettedHref(item.href);
        return {
            id: item.id,
            title: item.label,
            children: (
                <ul className={styles.mobileList}>
                    {safeHref && (
                        <li>
                            <a
                                href={safeHref}
                                className={styles.viewAllLink}
                                onClick={(event) => handleAnchorClick(event, item)}
                            >
                                {formatViewAll(item.label)}
                            </a>
                        </li>
                    )}
                    {(item.children ?? []).map((child) => (
                        <li key={child.id}>{renderLeaf(child)}</li>
                    ))}
                </ul>
            ),
        };
    });

    const activeGroupHref = activeGroup ? vettedHref(activeGroup.href) : undefined;

    return (
        <nav className={cn(styles.root, className)} aria-label={ariaLabel}>
            <details ref={detailsRef} className={styles.details} onToggle={handleToggle}>
                <summary className={styles.summary}>
                    <span>{triggerLabel}</span>
                    <ChevronDown size={16} className={styles.chevron} aria-hidden />
                </summary>

                <div className={styles.panel}>
                    <div className={styles.desktop}>
                        <div ref={groupsRef} className={styles.groups}>
                            {indicator.visible && (
                                <span
                                    aria-hidden
                                    className={styles.indicator}
                                    style={{
                                        transform: `translateY(${indicator.top}px)`,
                                        height: `${indicator.height}px`,
                                    }}
                                />
                            )}
                            {items.map((item) => {
                                const isActive = item.id === resolvedActiveId;
                                const safeHref = vettedHref(item.href);
                                const commonProps = {
                                    "data-active": isActive || undefined,
                                    className: cn(
                                        styles.groupItem,
                                        isActive && styles.groupItemActive,
                                    ),
                                    onMouseEnter: () => scheduleActive(item.id),
                                    onMouseLeave: clearHoverTimer,
                                    onFocus: () => activateImmediately(item.id),
                                };
                                const inner = (
                                    <>
                                        <span className={styles.groupLabel}>{item.label}</span>
                                        {item.count !== undefined && (
                                            <span className={styles.count}>{item.count}</span>
                                        )}
                                    </>
                                );
                                if (safeHref) {
                                    return (
                                        <a
                                            key={item.id}
                                            href={safeHref}
                                            ref={(node) => {
                                                if (node) groupNodesRef.current.set(item.id, node);
                                                else groupNodesRef.current.delete(item.id);
                                            }}
                                            onClick={(event) => {
                                                activateImmediately(item.id);
                                                handleAnchorClick(event, item);
                                            }}
                                            {...commonProps}
                                        >
                                            {inner}
                                        </a>
                                    );
                                }
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        ref={(node) => {
                                            if (node) groupNodesRef.current.set(item.id, node);
                                            else groupNodesRef.current.delete(item.id);
                                        }}
                                        onClick={() => {
                                            activateImmediately(item.id);
                                            handleButtonClick(item);
                                        }}
                                        {...commonProps}
                                    >
                                        {inner}
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.submenu}>
                            {activeGroup && (
                                <>
                                    <div className={styles.submenuHeader}>
                                        <h3 className={styles.submenuTitle}>{activeGroup.label}</h3>
                                        {activeGroupHref && (
                                            <a
                                                href={activeGroupHref}
                                                className={styles.viewAllLink}
                                                onClick={(event) =>
                                                    handleAnchorClick(event, activeGroup)
                                                }
                                            >
                                                {formatViewAll(activeGroup.label)}
                                            </a>
                                        )}
                                    </div>
                                    <ul
                                        className={styles.grid}
                                        aria-label={text.t("tempest.megaMenu.subitems")}
                                    >
                                        {(activeGroup.children ?? []).map((child) => (
                                            <li key={child.id}>{renderLeaf(child)}</li>
                                        ))}
                                    </ul>
                                </>
                            )}
                        </div>
                    </div>

                    <div className={styles.mobile}>
                        <Accordion items={accordionItems} />
                    </div>
                </div>
            </details>
        </nav>
    );
}
