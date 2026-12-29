import { Bar, BarChart as RBarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { referenceLineElements } from "./cartesian";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { ChartFrame } from "./frame";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter, toTooltipLabelFormatter } from "./types";
import type { CartesianAxisChartProps } from "./types";

/**
 * BarChart — themed wrapper over recharts `BarChart`.
 *
 * Plots one bar series per entry in `categories`, colored from `colors`
 * (cycling the `--tempest-chart-*` theme tokens by default). When `stack` is set, all
 * bars share a stackId. `referenceLines` marks fixed values such as a target.
 * When `width` is provided the chart renders at that fixed size without a
 * ResponsiveContainer; otherwise it fills its parent. `loading` swaps in a
 * skeleton and an empty `data` the empty state, both at the chart's height.
 */
export function BarChart({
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
    yAxisAllowDecimals,
    yAxisDomain,
    xAxisFormatter,
    xAxisInterval,
    xAxisPadding,
    tooltipLabelFormatter,
    referenceLines,
    loading,
    emptyState,
    className,
}: CartesianAxisChartProps) {
    const palette = useChartColors(colors);
    const chrome = useChartChrome();
    const stackId = stack ? "stack" : undefined;

    const chart = (
        <RBarChart data={data} width={width} height={height}>
            {showGrid ? <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} /> : null}
            <XAxis
                dataKey={index}
                tickFormatter={xAxisFormatter}
                interval={xAxisInterval}
                padding={xAxisPadding}
                stroke={chrome.axis}
                tick={{ fill: chrome.axis }}
            />
            <YAxis
                width={yAxisWidth}
                tickFormatter={yAxisFormatter ?? valueFormatter}
                allowDecimals={yAxisAllowDecimals}
                domain={yAxisDomain}
                stroke={chrome.axis}
                tick={{ fill: chrome.axis }}
            />
            {showTooltip ? (
                <Tooltip
                    {...CHART_TOOLTIP_STYLES}
                    cursor={{ fill: chrome.grid }}
                    formatter={toTooltipFormatter(valueFormatter)}
                    labelFormatter={toTooltipLabelFormatter(
                        tooltipLabelFormatter ?? xAxisFormatter,
                    )}
                />
            ) : null}
            {showLegend ? <Legend formatter={renderChartLegendText} /> : null}
            {referenceLineElements(referenceLines, chrome)}
            {categories.map((category, i) => (
                <Bar
                    key={category}
                    dataKey={category}
                    name={seriesName(labels, category)}
                    stackId={stackId}
                    fill={palette[i % palette.length]}
                />
            ))}
        </RBarChart>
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
