import { Cell, Legend, Pie, PieChart as RPieChart, Tooltip } from "recharts";
import { CHART_TOOLTIP_STYLES, renderChartLegendText } from "./chrome";
import { ChartFrame } from "./frame";
import { useChartColors } from "./use-chart-colors";
import { toTooltipFormatter } from "./types";
import type { PieChartProps } from "./types";

/**
 * PieChart — themed wrapper over recharts `PieChart`.
 *
 * Renders one slice per row, reading the numeric value from `category` and the
 * label from `index`. Each slice is colored from `colors` (cycling
 * the `--tempest-chart-*` theme tokens by default). When `donut` is set the pie gets a
 * non-zero inner radius. When `width` is provided the chart renders at that
 * fixed size without a ResponsiveContainer; otherwise it fills its parent.
 * `loading` swaps in a skeleton and an empty `data` the empty state, both at the
 * chart's height.
 */
export function PieChart({
    data,
    category,
    index,
    colors,
    height = 300,
    width,
    donut = false,
    showLegend = true,
    showTooltip = true,
    valueFormatter,
    loading,
    emptyState,
    className,
}: PieChartProps) {
    const palette = useChartColors(colors);
    const chart = (
        <RPieChart width={width} height={height}>
            {showTooltip ? (
                <Tooltip {...CHART_TOOLTIP_STYLES} formatter={toTooltipFormatter(valueFormatter)} />
            ) : null}
            {showLegend ? <Legend formatter={renderChartLegendText} /> : null}
            <Pie
                data={data}
                dataKey={category}
                nameKey={index}
                innerRadius={donut ? "60%" : 0}
                outerRadius="80%"
            >
                {data.map((row, i) => (
                    <Cell key={`${String(row[index])}-${i}`} fill={palette[i % palette.length]} />
                ))}
            </Pie>
        </RPieChart>
    );

    return (
        <ChartFrame
            empty={data.length === 0}
            loading={loading}
            emptyState={emptyState}
            height={height}
            width={width}
            className={className}
        >
            {chart}
        </ChartFrame>
    );
}
