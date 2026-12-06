import { useEffect, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { FooterLandmarkContext } from "../Footer/landmark";
import { MainLandmarkContext } from "./landmark";
import styles from "./AppShell.module.css";

export interface AppShellProps extends HTMLAttributes<HTMLDivElement> {
    /** Top navigation bar (Navbar / custom). Renders on every breakpoint. */
    navbar?: ReactNode;
    /** Side navigation (Sidebar). Hidden below `md` — pair with `<Drawer>` for mobile. */
    sidebar?: ReactNode;
    /** Mobile-only bottom navigation (BottomNavigation). Hidden at `md+`. */
    bottomNav?: ReactNode;
    /**
     * Footer rendered after the main content, inside a `<footer>` — the page's
     * `contentinfo` landmark, so plain content (`<small>© 2026</small>`) is found
     * by a screen reader's landmark list without the app remembering the element.
     * A `<Footer>` passed here renders its own root as a `<div>`, so there is one
     * landmark and no `<footer>` nested in a `<footer>`. Pass content, not a raw
     * `<footer>` element: that one would nest.
     */
    footer?: ReactNode;
    /** Breakpoint at which the sidebar appears. Default `"md"`. */
    sidebarBreakpoint?: "sm" | "md" | "lg" | "xl";
    children?: ReactNode;
}

/**
 * Full app layout — composes [[Navbar]] + [[Sidebar]] + content +
 * [[BottomNavigation]] + [[Footer]] with responsive behaviour:
 *
 * - **Desktop (`>= sidebarBreakpoint`)**: navbar + sidebar + main + footer.
 * - **Mobile (`< sidebarBreakpoint`)**: navbar + main + bottom nav + footer
 *   (sidebar hidden — app should expose it via `<Drawer>` from a hamburger).
 *
 * While the bottom navigation is on screen the shell publishes its height, safe
 * area included, as `--tempest-bottom-nav-height` on the document root, so a
 * bottom-pinned overlay (`<InstallBanner position="bottom">`) clears the bar
 * without the app measuring anything. The variable lives on the root rather than
 * on the shell because such overlays are often rendered next to the shell, not
 * inside it; it is removed when the bar leaves (wide viewport, unmount).
 *
 * @example
 * <AppShell
 *     navbar={<Navbar logo={<Brand />} actions={<UserMenu />} />}
 *     sidebar={<Sidebar items={sections} value={tab} onChange={setTab} />}
 *     bottomNav={<BottomNavigation items={sections} value={tab} onChange={setTab} />}
 *     footer={<Footer brand={<Brand />} bottom={<small>© 2026</small>} />}
 * >
 *     <Page title="Dashboard">{content}</Page>
 * </AppShell>
 */
export function AppShell({
    navbar,
    sidebar,
    bottomNav,
    footer,
    sidebarBreakpoint = "md",
    className,
    children,
    ...props
}: AppShellProps) {
    const bp = useBreakpoint();
    const showSidebar = bp.above(sidebarBreakpoint);
    const hasBottomNav = Boolean(bottomNav) && !showSidebar;
    const bottomNavRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const node = bottomNavRef.current;
        if (!hasBottomNav || !node) return;
        const root = document.documentElement;
        const publish = (): void => {
            root.style.setProperty("--tempest-bottom-nav-height", `${node.offsetHeight}px`);
        };
        publish();
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
        observer?.observe(node);
        return () => {
            observer?.disconnect();
            root.style.removeProperty("--tempest-bottom-nav-height");
        };
    }, [hasBottomNav]);
    return (
        <div className={cn(styles.shell, className)} {...props}>
            {navbar && <div className={styles.navbar}>{navbar}</div>}
            <div className={styles.row}>
                {sidebar && showSidebar && <div className={styles.sidebar}>{sidebar}</div>}
                <main className={styles.main}>
                    <MainLandmarkContext.Provider value={true}>
                        {children}
                    </MainLandmarkContext.Provider>
                </main>
            </div>
            {footer && (
                <footer className={styles.footer}>
                    <FooterLandmarkContext.Provider value={true}>
                        {footer}
                    </FooterLandmarkContext.Provider>
                </footer>
            )}
            {hasBottomNav && (
                <div ref={bottomNavRef} className={styles.bottomNav}>
                    {bottomNav}
                </div>
            )}
        </div>
    );
}
