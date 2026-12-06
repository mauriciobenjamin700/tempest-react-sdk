import { resolveChartColors } from "./palette";
import { useThemeResolved } from "./use-theme-resolved";

/**
 * Theme-aware series colors for a chart.
 *
 * Resolves the `--tempest-chart-*` tokens on mount and again whenever the theme
 * attribute flips, so switching to dark re-colors the series instead of leaving
 * light-theme colors on a dark canvas. Passing `explicit` short-circuits the
 * whole thing — an explicit `colors` prop always wins and no observer is set up.
 *
 * @param explicit - Colors passed by the caller. When present, returned as-is.
 * @param element - Element to resolve tokens against. Default `<html>`.
 * @returns Colors in cycle order.
 *
 * @example
 * ```tsx
 * function Sales({ data }: { data: ChartDatum[] }) {
 *   const colors = useChartColors();
 *   return <BarChart data={data} index="month" categories={["revenue"]} colors={colors} />;
 * }
 * ```
 */
export function useChartColors(explicit?: string[], element?: Element | null): string[] {
    const resolved = useThemeResolved(resolveChartColors, element, explicit === undefined);
    return explicit ?? resolved;
}
