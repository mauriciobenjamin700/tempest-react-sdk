import {
    Area,
    AreaChart as RAreaChart,
    CartesianGrid,
    Legend,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { referenceLineElements, seriesStrokeProps } from "./cartesian";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { ChartFrame } from "./frame";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter, toTooltipLabelFormatter } from "./types";
import type { AreaChartProps } from "./types";

/**
 * AreaChart — themed wrapper over recharts `AreaChart`.
 *
 * Plots one filled area per entry in `categories`, colored from `colors`
 * (cycling the `--tempest-chart-*` theme tokens by default). When `stack` is set, all
 * areas share a stackId. `seriesStyle` draws a series' stroke dashed or thinner,
 * and `referenceLines` marks fixed values such as a target. When `width` is
 * provided the chart renders at that fixed size without a ResponsiveContainer;
 * otherwise it fills its parent. `loading` swaps in a skeleton and an empty `data`
 * the empty state, both at the chart's height.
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
    yAxisAllowDecimals,
    yAxisDomain,
    xAxisFormatter,
    xAxisInterval,
    xAxisPadding,
    tooltipLabelFormatter,
    referenceLines,
    seriesStyle,
    curveType = "monotone",
    animation,
    loading,
    emptyState,
    className,
}: AreaChartProps) {
    const palette = useChartColors(colors);
    const chrome = useChartChrome();
    const stackId = stack ? "stack" : undefined;

    const chart = (
        <RAreaChart data={data} width={width} height={height}>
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
                    cursor={{ stroke: chrome.axis }}
                    formatter={toTooltipFormatter(valueFormatter)}
                    labelFormatter={toTooltipLabelFormatter(
                        tooltipLabelFormatter ?? xAxisFormatter,
                    )}
                />
            ) : null}
            {showLegend ? <Legend formatter={renderChartLegendText} /> : null}
            {referenceLineElements(referenceLines, chrome)}
            {categories.map((category, i) => {
                const color = palette[i % palette.length];
                const style = seriesStyle?.[category];
                return (
                    <Area
                        key={category}
                        type={style?.curveType ?? curveType}
                        dataKey={category}
                        name={seriesName(labels, category)}
                        stackId={stackId}
                        stroke={color}
                        fill={color}
                        fillOpacity={0.3}
                        isAnimationActive={animation}
                        {...seriesStrokeProps(style)}
                    />
                );
            })}
        </RAreaChart>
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
