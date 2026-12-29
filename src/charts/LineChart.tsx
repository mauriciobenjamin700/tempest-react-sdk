import {
    CartesianGrid,
    Legend,
    Line,
    LineChart as RLineChart,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { referenceLineElements, seriesStrokeProps } from "./cartesian";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { ChartFrame } from "./frame";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter, toTooltipLabelFormatter } from "./types";
import type { LineChartProps } from "./types";

/**
 * LineChart — themed wrapper over recharts `LineChart`.
 *
 * Plots one line per entry in `categories`, colored from `colors` (cycling
 * the `--tempest-chart-*` theme tokens by default). It takes no `stack`: recharts'
 * `Line` has no stack id, and the prop the shared type used to carry here was a
 * silent no-op (#928). `seriesStyle` draws a series dashed or thinner, and
 * `referenceLines` marks fixed values such as a target. When `width` is provided
 * the chart renders at that fixed size without a ResponsiveContainer; otherwise it
 * fills its parent. `loading` swaps in a skeleton and an empty `data` the empty
 * state, both at the chart's height.
 */
export function LineChart({
    data,
    index,
    categories,
    colors,
    height = 300,
    width,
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
    showDots = false,
    animation,
    loading,
    emptyState,
    className,
}: LineChartProps) {
    const palette = useChartColors(colors);
    const chrome = useChartChrome();
    const chart = (
        <RLineChart data={data} width={width} height={height}>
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
                const style = seriesStyle?.[category];
                return (
                    <Line
                        key={category}
                        type={style?.curveType ?? curveType}
                        dataKey={category}
                        name={seriesName(labels, category)}
                        stroke={palette[i % palette.length]}
                        dot={showDots}
                        isAnimationActive={animation}
                        {...seriesStrokeProps(style)}
                    />
                );
            })}
        </RLineChart>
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
