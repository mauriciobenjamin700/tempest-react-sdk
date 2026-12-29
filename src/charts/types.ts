import type { ReactNode } from "react";
import type {
    Formatter,
    NameType,
    ValueType,
} from "recharts/types/component/DefaultTooltipContent";

/**
 * @tempest-limits props-count — these are the recharts wrapper's surface, and each
 * prop maps to one recharts element the wrapper renders: data/index/categories to
 * the series, colors to Cell, showLegend/showGrid/showTooltip to
 * Legend/CartesianGrid/Tooltip, valueFormatter to the tick and tooltip formatters,
 * labels to each series' `name`, yAxisWidth/yAxisFormatter to the YAxis.
 * Cutting the list means the caller drops to raw recharts for whatever was cut,
 * which is the thing the wrapper exists to avoid.
 */
/**
 * Tabular data consumed by every chart: an array of rows, where each row maps a
 * column key to a string (label) or number (value).
 */
export type ChartData = Array<Record<string, string | number>>;

/**
 * Recharts tooltip formatters receive a loosely-typed value. This adapts a
 * friendly `(value: number) => string` formatter into a recharts `Formatter`,
 * coercing the incoming value to a number first.
 *
 * @param valueFormatter - The user-supplied numeric formatter, if any.
 * @returns A recharts-compatible formatter, or undefined when none was given.
 */
export function toTooltipFormatter(
    valueFormatter?: (value: number) => string,
): Formatter<ValueType, NameType> | undefined {
    if (!valueFormatter) return undefined;
    return (value: ValueType | undefined): string => valueFormatter(Number(value));
}

/**
 * Loading and empty states, shared by every chart.
 *
 * Every page that drew a chart composed the same ternary by hand —
 * `isLoading ? <Skeleton /> : data.length ? <LineChart /> : <EmptyState />` —
 * because with `data=[]` recharts still draws the axis line, the grid and the
 * legend entries, which reads as a broken chart (#929, measured in jsdom on
 * recharts 3.11: one x-axis line, one grid and one legend item per series).
 */
export interface ChartStateProps {
    /**
     * Render a skeleton in place of the chart, at the same `height` (and `width`,
     * when fixed), so the page does not jump when the data arrives. Wins over the
     * empty state.
     */
    loading?: boolean;
    /**
     * What to render when `data` is empty, in a box of the chart's height. Default:
     * an `EmptyState` titled with `tempest.charts.empty` from the active
     * `I18nProvider` ("Sem dados para exibir" / "No data to display").
     */
    emptyState?: ReactNode;
}

/**
 * Adapt a category formatter into a recharts tooltip `labelFormatter`.
 *
 * recharts types the header as any `ReactNode`, while the caller's formatter
 * takes the `index` value it wrote into the data. A string or number goes through
 * the formatter; anything else recharts hands over is shown as it came.
 *
 * @param labelFormatter - `tooltipLabelFormatter`, or `xAxisFormatter` in its place.
 * @returns A recharts-compatible label formatter, or undefined when none was given.
 */
export function toTooltipLabelFormatter(
    labelFormatter?: (value: ChartCategoryValue) => string,
): ((label: ReactNode) => ReactNode) | undefined {
    if (!labelFormatter) return undefined;
    return (label: ReactNode): ReactNode =>
        typeof label === "string" || typeof label === "number" ? labelFormatter(label) : label;
}

/**
 * Shared props for the cartesian chart family (Area, Bar, Line) and Radar.
 *
 * Each chart plots one series per entry in `categories`, reading values from the
 * matching key on every row, and uses `index` for the category axis.
 */
export interface CartesianChartProps extends ChartStateProps {
    /** Rows of data to plot. */
    data: ChartData;
    /** Row key used for the x-axis (cartesian) or angle axis (radar). */
    index: string;
    /** Row keys to plot, one series each. */
    categories: string[];
    /** Series colors, cycled per category. Defaults to {@link DEFAULT_CHART_COLORS}. */
    colors?: string[];
    /** Chart height in pixels. Defaults to 300. */
    height?: number;
    /**
     * Fixed chart width in pixels. When set, the chart renders at this explicit
     * width WITHOUT a ResponsiveContainer (useful for tests/SSR). When omitted,
     * the chart fills its parent via a ResponsiveContainer.
     */
    width?: number;
    /** Stack all series on a shared stackId instead of grouping them. */
    stack?: boolean;
    /** Render the legend. Defaults to true. */
    showLegend?: boolean;
    /** Render the cartesian grid. Defaults to true. */
    showGrid?: boolean;
    /** Render the tooltip. Defaults to true. */
    showTooltip?: boolean;
    /** Format numeric values for tooltip/axis display. */
    valueFormatter?: (value: number) => string;
    /**
     * Display name per series, keyed by the entry in `categories`.
     *
     * The legend and the tooltip show this text; the data keeps its own keys. A
     * translated screen passes `labels={{ done: t("series.done") }}` and leaves
     * the rows as the API sent them, instead of rebuilding every row with the
     * translated sentence as its key. A category with no entry shows its key.
     */
    labels?: Record<string, string>;
    /** Extra class name applied to the chart wrapper. */
    className?: string;
}

/**
 * Props for the value axis of the cartesian charts (Area, Bar, Line).
 */
export interface ValueAxisProps {
    /**
     * Width of the value (Y) axis, in pixels, or `"auto"` to fit the widest tick
     * label. Default `"auto"`.
     *
     * recharts reserves a fixed 60 px by default, and a formatted value wider than
     * that is clipped at the chart's left edge: `"R$ 50.000"` lost its first 10 px
     * at every viewport width (#740, measured in Chromium). `"auto"` measures the
     * rendered ticks and grows the axis to fit them. Pass a number to pin the
     * width, for example to line up the plot areas of charts stacked one above the
     * other.
     */
    yAxisWidth?: number | "auto";
    /**
     * Format the value-axis tick labels only. Defaults to `valueFormatter`.
     *
     * The axis and the tooltip compete for different things: the tooltip has room
     * for `R$ 186.430,00`, the axis on a phone does not. Pass a compact formatter
     * here and keep the exact one in `valueFormatter` for the tooltip.
     */
    yAxisFormatter?: (value: number) => string;
    /**
     * Whether the value (Y) axis may generate fractional ticks. Pass `false` for
     * integer counts so small series never show values like `0.5` or `1.5`.
     */
    yAxisAllowDecimals?: boolean;
    /**
     * Explicit domain for the value (Y) axis (for example `[0, "auto"]` to anchor
     * non-negative count series at zero). Forwarded directly to recharts' `YAxis`.
     */
    yAxisDomain?: ChartAxisDomain;
}

/** A single bound in a numeric axis domain, matching recharts' `AxisDomainItem`. */
export type ChartAxisDomainItem =
    string | number | ((value: number) => string | number) | "auto" | "dataMin" | "dataMax";

/** Value-axis domain configuration, matching recharts' `AxisDomain`. */
export type ChartAxisDomain =
    | ReadonlyArray<string>
    | ReadonlyArray<number>
    | readonly [ChartAxisDomainItem, ChartAxisDomainItem];

/** Tick-skipping strategy for the category (X) axis, matching recharts' `AxisInterval`. */
export type ChartAxisInterval =
    | number
    | "preserveStart"
    | "preserveEnd"
    | "preserveStartEnd"
    | "equidistantPreserveStart"
    | "equidistantPreserveEnd";

/** Horizontal padding for the category (X) axis, matching recharts' `XAxisPadding`. */
export type ChartXAxisPadding = { left?: number; right?: number } | "gap" | "no-gap";

/** Interpolation curve used by `LineChart` and `AreaChart`. */
export type ChartCurveType =
    "monotone" | "linear" | "step" | "stepBefore" | "stepAfter" | "natural" | "basis";

/** A raw value of the category (X) axis: the `index` column of a row. */
export type ChartCategoryValue = string | number;

/**
 * A horizontal line at a fixed value, such as a latency target or an error
 * ceiling.
 */
export interface ChartReferenceLine {
    /** Position on the value axis. The axis domain grows to include it. */
    y: number;
    /** Text drawn at the right end of the line, above it. */
    label?: string;
    /**
     * Line color, as a literal color. Default: the `--tempest-chart-axis` token,
     * re-read when the theme flips. Like `colors`, `var(...)` does not work here:
     * recharts writes it as an SVG presentation attribute.
     */
    color?: string;
    /** Draw the line dashed. Default `true`, so it never reads as a series. */
    dashed?: boolean;
}

/**
 * Props for the category (X) axis and the overlays of the cartesian charts
 * (Area, Bar, Line).
 */
export interface CategoryAxisProps {
    /**
     * Format the category-axis tick labels. Receives the raw `index` value, so an
     * epoch-ms timestamp can stay a number in the data and be formatted here.
     */
    xAxisFormatter?: (value: ChartCategoryValue) => string;
    /**
     * Format the tooltip header — the category under the cursor. Defaults to
     * `xAxisFormatter`.
     *
     * The tick and the header compete like the value axis and the tooltip do: the
     * tick has room for `14h`, the header for `21/12/2026 14:00`.
     */
    tooltipLabelFormatter?: (value: ChartCategoryValue) => string;
    /**
     * Tick interval strategy on the category (X) axis. Pass `0` or
     * `"preserveStartEnd"` when short interval labels would otherwise drop the
     * first tick on narrow viewports.
     */
    xAxisInterval?: ChartAxisInterval;
    /**
     * Distance between the plot edge and the first/last category tick (for example
     * `{ left: 16, right: 16 }` or `"gap"`), forwarded to recharts' `XAxis`.
     */
    xAxisPadding?: ChartXAxisPadding;
    /** Horizontal reference lines drawn over the plot area. */
    referenceLines?: ChartReferenceLine[];
}

/**
 * Props for the cartesian charts — {@link CartesianChartProps} plus the value
 * and category axis settings.
 */
export type CartesianAxisChartProps = CartesianChartProps & ValueAxisProps & CategoryAxisProps;

/** Stroke style of one line or area series. */
export interface ChartSeriesStyle {
    /** Draw the series stroke dashed; its legend icon turns into a dashed line too. */
    dashed?: boolean;
    /** Stroke width in pixels. recharts' default is 1. */
    strokeWidth?: number;
    /** Override the chart's `curveType` for this series only. */
    curveType?: ChartCurveType;
}

/** Per-series stroke styles, for the charts that draw a stroke (Area, Line). */
export interface SeriesStyleProps {
    /**
     * Stroke style per series, keyed by the entry in `categories`. A series with
     * no entry keeps the default stroke.
     *
     * Made for the series that should not dominate the others: a maximum drawn
     * dashed and thinner next to p50 and p95.
     */
    seriesStyle?: Record<string, ChartSeriesStyle>;
    /**
     * Interpolation curve applied to all series unless overridden in
     * `seriesStyle`. Default `"monotone"`.
     *
     * Use `"linear"` or `"stepAfter"` for discrete non-negative counts that hit
     * zero: `"monotone"` can visually dip below zero while animating or curving
     * between steep neighbours (#991).
     */
    curveType?: ChartCurveType;
    /**
     * Toggle recharts' entrance animation (`isAnimationActive`). Default leaves
     * recharts' default active; pass `false` for instant rendering.
     */
    animation?: boolean;
}

/** Props for {@link AreaChart}. */
export type AreaChartProps = CartesianAxisChartProps & SeriesStyleProps;

/**
 * Props for {@link LineChart}: {@link AreaChartProps} without `stack`, plus
 * `showDots`.
 *
 * recharts' `Line` has no `stackId`, so the `stack` the shared props used to
 * carry was accepted and silently ignored (#928). Leaving it out of the type turns
 * the no-op into a compile error.
 */
export type LineChartProps = Omit<AreaChartProps, "stack"> & {
    /** Render point markers on each line series. Default `false`. */
    showDots?: boolean;
};

/**
 * Display name of one series: its entry in `labels`, or the key itself.
 *
 * @param labels - The `labels` prop, if any.
 * @param category - The series' data key.
 * @returns The text the legend and the tooltip show for the series.
 */
export function seriesName(labels: Record<string, string> | undefined, category: string): string {
    return labels?.[category] ?? category;
}

/**
 * Props for the {@link PieChart} component.
 */
export interface PieChartProps extends ChartStateProps {
    /** Rows of data to plot, one slice each. */
    data: ChartData;
    /** Row key holding the numeric slice value. */
    category: string;
    /** Row key holding the slice name/label. */
    index: string;
    /** Slice colors, cycled per slice. Defaults to {@link DEFAULT_CHART_COLORS}. */
    colors?: string[];
    /** Chart height in pixels. Defaults to 300. */
    height?: number;
    /**
     * Fixed chart width in pixels. When set, the chart renders at this explicit
     * width WITHOUT a ResponsiveContainer (useful for tests/SSR).
     */
    width?: number;
    /** Render as a donut (non-zero inner radius) instead of a full pie. */
    donut?: boolean;
    /** Render the legend. Defaults to true. */
    showLegend?: boolean;
    /** Render the tooltip. Defaults to true. */
    showTooltip?: boolean;
    /** Format numeric values for tooltip display. */
    valueFormatter?: (value: number) => string;
    /** Extra class name applied to the chart wrapper. */
    className?: string;
}
