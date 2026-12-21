import type { ReactElement } from "react";
import { ReferenceLine } from "recharts";
import type { LegendType } from "recharts";
import type { ChartChrome } from "./chrome";
import type { ChartReferenceLine, ChartSeriesStyle } from "./types";

/**
 * Dash pattern of a dashed series or reference line, in pixels: 6 on, 4 off.
 *
 * Long enough to read as dashed at the 1 px default stroke, short enough that a
 * line over a narrow chart still shows several dashes.
 */
export const CHART_DASH = "6 4";

/**
 * The `<ReferenceLine>` elements for a cartesian chart.
 *
 * Internal. Each line takes `ifOverflow="extendDomain"`: recharts' default
 * (`"discard"`) drops a line outside the data's range, and a target the data
 * never reached is exactly the line the reader needs to see. The label is set in
 * the axis token rather than in the line color, for the reason the legend labels
 * are: a series-like color as text fails the 4.5:1 floor.
 *
 * @param lines - The `referenceLines` prop.
 * @param chrome - The resolved axis and grid colors.
 * @returns One element per line, keyed by position.
 */
export function referenceLineElements(
    lines: ChartReferenceLine[] | undefined,
    chrome: ChartChrome,
): ReactElement[] {
    if (!lines) return [];
    return lines.map((line, i) => (
        <ReferenceLine
            key={`reference-${i}-${line.y}`}
            y={line.y}
            stroke={line.color ?? chrome.axis}
            strokeDasharray={line.dashed === false ? undefined : CHART_DASH}
            ifOverflow="extendDomain"
            label={
                line.label === undefined
                    ? undefined
                    : { value: line.label, position: "insideBottomRight", fill: chrome.axis }
            }
        />
    ));
}

/** The stroke props {@link seriesStrokeProps} hands to a `Line` or an `Area`. */
export interface SeriesStrokeProps {
    strokeDasharray?: string;
    strokeWidth?: number;
    legendType?: LegendType;
}

/**
 * Stroke props of one series from its `seriesStyle` entry.
 *
 * Internal. A dashed series gets the `plainline` legend icon: it is the only
 * built-in icon recharts draws with the series' `strokeDasharray` (recharts
 * 3.11, `DefaultLegendContent`), so the default `line` icon would show a solid
 * stroke next to a dashed series.
 *
 * @param style - The series' entry in `seriesStyle`, if any.
 * @returns Props to spread on the series element; empty for no style.
 */
export function seriesStrokeProps(style: ChartSeriesStyle | undefined): SeriesStrokeProps {
    const props: SeriesStrokeProps = {};
    if (style?.strokeWidth !== undefined) props.strokeWidth = style.strokeWidth;
    if (style?.dashed) {
        props.strokeDasharray = CHART_DASH;
        props.legendType = "plainline";
    }
    return props;
}
