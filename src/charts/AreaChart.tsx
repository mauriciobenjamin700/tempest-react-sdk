import {
    Area,
    AreaChart as RAreaChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { cn } from "@/utils/cn";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter } from "./types";
import type { CartesianAxisChartProps } from "./types";

/**
 * AreaChart — themed wrapper over recharts `AreaChart`.
 *
 * Plots one filled area per entry in `categories`, colored from `colors`
 * (cycling the `--tempest-chart-*` theme tokens by default). When `stack` is set, all
 * areas share a stackId. When `width` is provided the chart renders at that
 * fixed size without a ResponsiveContainer; otherwise it fills its parent.
 */
export function AreaChart({
    data,
    index,
    categories,
    colors,
    height = 300,
    width,
    stack = false,
    showLegend = true,
    showGrid = true,
    showTooltip = true,
    valueFormatter,
    labels,
    yAxisWidth = "auto",
    yAxisFormatter,
    className,
}: CartesianAxisChartProps) {
    const palette = useChartColors(colors);
    const chrome = useChartChrome();
    const stackId = stack ? "stack" : undefined;

    const chart = (
        <RAreaChart data={data} width={width} height={height}>
            {showGrid ? <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} /> : null}
            <XAxis dataKey={index} stroke={chrome.axis} tick={{ fill: chrome.axis }} />
            <YAxis
                width={yAxisWidth}
                tickFormatter={yAxisFormatter ?? valueFormatter}
                stroke={chrome.axis}
                tick={{ fill: chrome.axis }}
            />
            {showTooltip ? (
                <Tooltip
                    {...CHART_TOOLTIP_STYLES}
                    cursor={{ stroke: chrome.axis }}
                    formatter={toTooltipFormatter(valueFormatter)}
                />
            ) : null}
            {showLegend ? <Legend formatter={renderChartLegendText} /> : null}
            {categories.map((category, i) => {
                const color = palette[i % palette.length];
                return (
                    <Area
                        key={category}
                        type="monotone"
                        dataKey={category}
                        name={seriesName(labels, category)}
                        stackId={stackId}
                        stroke={color}
                        fill={color}
                        fillOpacity={0.3}
                    />
                );
            })}
        </RAreaChart>
    );

    return (
        <div className={cn(className)}>
            {width !== undefined ? (
                chart
            ) : (
                <ResponsiveContainer width="100%" height={height}>
                    {chart}
                </ResponsiveContainer>
            )}
        </div>
    );
}
