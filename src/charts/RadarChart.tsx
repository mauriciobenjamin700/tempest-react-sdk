import {
    Legend,
    PolarAngleAxis,
    PolarGrid,
    PolarRadiusAxis,
    RadarChart as RRadarChart,
    Radar,
    ResponsiveContainer,
    Tooltip,
} from "recharts";
import { cn } from "@/utils/cn";
import { CHART_TOOLTIP_STYLES, renderChartLegendText, useChartChrome } from "./chrome";
import { useChartColors } from "./use-chart-colors";
import { seriesName, toTooltipFormatter } from "./types";
import type { CartesianChartProps } from "./types";

/**
 * RadarChart — themed wrapper over recharts `RadarChart`.
 *
 * Plots one radar polygon per entry in `categories`, colored from `colors`
 * (cycling the `--tempest-chart-*` theme tokens by default). `index` drives the angle
 * axis. When `width` is provided the chart renders at that fixed size without a
 * ResponsiveContainer; otherwise it fills its parent.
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
