import type { CSSProperties, ReactNode } from "react";

import { resolveChartChrome } from "./palette";
import { useThemeResolved } from "./use-theme-resolved";

/**
 * Resolved colors for the non-series parts of a chart: grid lines and axes.
 */
export interface ChartChrome {
    /** Grid line color, from `--tempest-chart-grid`. */
    grid: string;
    /** Axis line and tick label color, from `--tempest-chart-axis`. */
    axis: string;
}

/**
 * Read both chrome tokens at once.
 *
 * Module-level so its identity is stable, which keeps the theme observer in
 * {@link useChartChrome} from being torn down and re-created on every render.
 *
 * @param element - Element to resolve against. Default `<html>`.
 * @returns The grid and axis colors.
 */
function resolveChrome(element?: Element | null): ChartChrome {
    return { grid: resolveChartChrome("grid", element), axis: resolveChartChrome("axis", element) };
}

/**
 * Theme-aware grid and axis colors for a chart.
 *
 * Recharts draws axis text, axis lines and grid lines with SVG presentation
 * attributes and hardcoded greys (`#666` text, `#ccc` grid), so a chart left at
 * the defaults ignores the theme: the axis text measured 3.38:1 on the dark
 * theme's `--tempest-bg`, under the 4.5:1 text floor. Presentation attributes do
 * not resolve `var()`, so the tokens are read from the computed style, as the
 * series colors are, and re-read whenever the theme flips.
 *
 * @param element - Element to resolve the tokens against. Default `<html>`; pass a
 *   subtree root when a section carries a scoped theme.
 * @returns The grid and axis colors.
 *
 * @example
 * ```tsx
 * import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
 * import { useChartChrome } from "tempest-react-sdk/charts";
 *
 * export function Custom({ data }: { data: Array<{ x: string; y: number }> }) {
 *     const chrome = useChartChrome();
 *     return (
 *         <LineChart width={400} height={200} data={data}>
 *             <CartesianGrid stroke={chrome.grid} />
 *             <XAxis dataKey="x" stroke={chrome.axis} tick={{ fill: chrome.axis }} />
 *             <YAxis stroke={chrome.axis} tick={{ fill: chrome.axis }} />
 *             <Line dataKey="y" />
 *         </LineChart>
 *     );
 * }
 * ```
 */
export function useChartChrome(element?: Element | null): ChartChrome {
    return useThemeResolved(resolveChrome, element, true);
}

/**
 * Tooltip box styles that follow the theme.
 *
 * The tooltip is HTML, not SVG, so unlike the axes it can take `var()` directly
 * and follow a scoped theme without a re-render. Recharts' default box is white
 * with a `#ccc` border in both themes, so on the dark theme the label inherited
 * the page's light text and measured 1.11:1. It also paints each row in its
 * series color, which is tuned for marks, not text: the green series measured
 * 3.30:1 on the light theme. Rows use the body text token instead; the series is
 * still named in the row and colored in the legend icon.
 */
export const CHART_TOOLTIP_STYLES: {
    contentStyle: CSSProperties;
    labelStyle: CSSProperties;
    itemStyle: CSSProperties;
} = {
    contentStyle: {
        backgroundColor: "var(--tempest-surface, #ffffff)",
        border: "1px solid var(--tempest-border, #e4e7ec)",
        borderRadius: "var(--tempest-radius-md, 8px)",
        color: "var(--tempest-text, #101828)",
    },
    labelStyle: { color: "var(--tempest-text, #101828)" },
    itemStyle: { color: "var(--tempest-text, #101828)" },
};

/**
 * Legend label renderer that sets the text in `--tempest-text-muted`.
 *
 * Recharts writes each legend label in its series color. The icon next to it
 * already carries the color, and as text the series palette fails the 4.5:1
 * floor: the green series measured 3.30:1 on the light theme. Only the label
 * changes; the icon keeps the series color.
 *
 * @param value - The series name recharts passes for the entry.
 * @returns The label wrapped in a span colored by the theme.
 */
export function renderChartLegendText(value: string | number): ReactNode {
    return <span style={{ color: "var(--tempest-text-muted, #475467)" }}>{value}</span>;
}
