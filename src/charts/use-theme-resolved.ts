import { useEffect, useState } from "react";

/**
 * Keep a value read from the theme tokens in sync with the theme.
 *
 * Runs `resolve` on mount and again whenever `data-tempest-theme`, `class` or
 * `style` changes on the target element or on the document root, which is what a
 * theme switch touches. Shared by {@link useChartColors} and
 * {@link useChartChrome} so both re-resolve on the same signal: a chart whose
 * series re-colored while its axis kept the light-theme grey would be half
 * themed.
 *
 * @param resolve - Reads the value from the computed style of the element it gets.
 * @param element - Element to resolve against. Default `<html>`.
 * @param enabled - When false, no observer is set up and the initial value stays.
 * @returns The latest resolved value.
 */
export function useThemeResolved<T>(
    resolve: (element?: Element | null) => T,
    element: Element | null | undefined,
    enabled: boolean,
): T {
    const [resolved, setResolved] = useState<T>(() => resolve(element));

    useEffect(() => {
        if (!enabled) return;
        if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;

        const target = element ?? document.documentElement;
        if (!target) return;

        const sync = (): void => setResolved(resolve(target));
        sync();

        const roots = new Set<Element>([target]);
        const documentRoot = target.ownerDocument?.documentElement;
        if (documentRoot) roots.add(documentRoot);

        const observer = new MutationObserver(sync);
        for (const root of roots) {
            observer.observe(root, {
                attributes: true,
                attributeFilter: ["data-tempest-theme", "class", "style"],
            });
        }

        return () => observer.disconnect();
    }, [resolve, element, enabled]);

    return resolved;
}
