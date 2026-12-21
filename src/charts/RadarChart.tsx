import {
    Legend,
    PolarAngleAxis,
    PolarGrid,
    PolarRadiusAxis,
    RadarChart as RRadarChart,
    Radar,
    Tooltip,
} from "recharts";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { ChartFrame } from "./frame";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter } from "./types";
import type { CartesianChartProps } from "./types";

/**
 * RadarChart — themed wrapper over recharts `RadarChart`.
 *
 * Plots one radar polygon per entry in `categories`, colored from `colors`
 * (cycling the `--tempest-chart-*` theme tokens by default). `index` drives the angle
 * axis. When `width` is provided the chart renders at that fixed size without a
 * ResponsiveContainer; otherwise it fills its parent. `loading` swaps in a
 * skeleton and an empty `data` the empty state, both at the chart's height.
 */
export function RadarChart({
    data,
    index,
    categories,
    colors,
    height = 300,
    width,
    showLegend = true,
    showTooltip = true,
    valueFormatter,
    labels,
    loading,
    emptyState,
    className,
}: CartesianChartProps) {
    const palette = useChartColors(colors);
    const chrome = useChartChrome();
    const chart = (
        <RRadarChart data={data} width={width} height={height}>
            <PolarGrid stroke={chrome.grid} />
            <PolarAngleAxis dataKey={index} stroke={chrome.axis} tick={{ fill: chrome.axis }} />
            <PolarRadiusAxis stroke={chrome.axis} tick={{ fill: chrome.axis }} />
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
                    <Radar
                        key={category}
                        dataKey={category}
                        name={seriesName(labels, category)}
                        stroke={color}
                        fill={color}
                        fillOpacity={0.3}
                    />
                );
            })}
        </RRadarChart>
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
