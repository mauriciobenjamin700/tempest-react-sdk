# Charts (recharts)

Charts turn numbers into shape: a trend that climbs, a slice that dominates, an
axis where one series crosses another. The SDK wraps
[recharts](https://recharts.org) in five themed components — `AreaChart`,
`BarChart`, `LineChart`, `PieChart`, and `RadarChart` — that take **plain tabular
data** (an array of objects) and handle axes, grid, legend, tooltip, and colors
for you.

You don't assemble `<XAxis>`/`<YAxis>`/`<Tooltip>` by hand: you pass `data`, say
which key is the axis (`index`) and which keys become series (`categories`), and
the component does the rest.

<!-- gallery:dataviz-scales -->
[![Escalas contínuas (heatmap) in the gallery](assets/gallery/dataviz-scales.webp)](gallery.md)

*Section `dataviz-scales` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

## Why a separate subpath

The charts don't come from the main barrel. You import them from
`tempest-react-sdk/charts`:

```tsx
import { BarChart, LineChart, AreaChart } from "tempest-react-sdk/charts";
```

!!! info "Why isolate the charts in a subpath?"
    `recharts` is a **heavy** dependency (D3 under the hood). Most Tempest apps
    draw no charts at all — and it would be unfair to charge that weight to
    everyone. So the charts live in a dedicated subpath and `recharts` is
    **externalized** out of the SDK bundle. Apps that never import from
    `tempest-react-sdk/charts` **pay nothing**: the app bundler's tree-shaking
    strips it all.

!!! tip "Only want the shape of the series? You don't need a chart"
    An inline mini-chart — a trend in a table cell, next to a KPI — is
    [`Sparkline`](./components/data.en.md#sparkline), which lives on the **root
    entry** and is plain SVG. No `recharts` involved. Use the charts on this page
    when the reader needs to **read values off an axis**.

This is the same **caller injects the heavy dependency** pattern the SDK already
uses in its telemetry adapters (Sentry/PostHog) and feature-flags adapters
(GrowthBook/LaunchDarkly): the SDK describes the integration, but the real
library is the app's responsibility. The difference here is that `recharts` is an
**optional peer dependency** — you install it once and all five components reuse
it.

### Install

```bash
npm i recharts
```

!!! warning "Without `recharts`, the charts won't render"
    Because `recharts` is an **optional** peer dep, `npm install
    tempest-react-sdk` does not pull it in. If you import from
    `tempest-react-sdk/charts` without having run `npm i recharts`, the build
    breaks with `Cannot find module 'recharts'`. Install it in the app that
    actually uses charts.

!!! note "recharts 3.2 or newer"
    The peer is `recharts@^3.2.0`: the Y axis that fits its labels
    (`yAxisWidth="auto"`) only exists from that version on: the `YAxis` code of
    2.15 and of 3.0/3.1 does not handle `"auto"` and adds the width up as a number.

## The cartesian family: Area, Bar, Line

`AreaChart`, `BarChart`, and `LineChart` share the **same** props interface,
`CartesianChartProps`. Learn one and you know all three — you only swap the
component name.

The mental model is always the same:

- `data` — your rows (array of objects).
- `index` — the key that becomes the **X axis** (labels: months, days, names…).
- `categories` — the keys that become **series** (one area/bar/line each).

### BarChart

```tsx
import { BarChart } from "tempest-react-sdk/charts";

const revenue = [
  { month: "Jan", income: 12000, cost: 8000 },
  { month: "Feb", income: 15000, cost: 9000 },
  { month: "Mar", income: 18000, cost: 9500 },
  { month: "Apr", income: 21000, cost: 11000 },
];

export function MonthlyRevenue() {
  return (
    <BarChart
      data={revenue}
      index="month"
      categories={["income", "cost"]}
      valueFormatter={(v) => `$${v.toLocaleString("en-US")}`}
      height={320}
    />
  );
}
```

Two series (`income`, `cost`), grouped side by side per month. The
`valueFormatter` formats the numbers in the tooltip **and** on the Y axis.

### LineChart

Same data shape, same `index` and `categories` — only the component changes:

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const visits = [
  { day: "Mon", organic: 320, paid: 120 },
  { day: "Tue", organic: 410, paid: 150 },
  { day: "Wed", organic: 380, paid: 90 },
  { day: "Thu", organic: 520, paid: 200 },
  { day: "Fri", organic: 610, paid: 240 },
];

export function WeeklyVisits() {
  return (
    <LineChart
      data={visits}
      index="day"
      categories={["organic", "paid"]}
      valueFormatter={(v) => v.toLocaleString("en-US")}
    />
  );
}
```

!!! note "`LineChart` does not take `stack`"
    recharts' `Line` has no `stackId`, so the `stack` that `LineChart` used to
    accept was silently ignored. Since #928 the prop is out of the type
    (`LineChartProps`): passing it is a compile error, not a no-op. To stack,
    use `AreaChart` or `BarChart`.

### AreaChart (with `stack`)

```tsx
import { AreaChart } from "tempest-react-sdk/charts";

const traffic = [
  { hour: "08h", desktop: 120, mobile: 80, tablet: 20 },
  { hour: "12h", desktop: 200, mobile: 160, tablet: 30 },
  { hour: "18h", desktop: 90, mobile: 240, tablet: 25 },
  { hour: "22h", desktop: 60, mobile: 300, tablet: 40 },
];

export function TrafficByDevice() {
  return (
    <AreaChart
      data={traffic}
      index="hour"
      categories={["desktop", "mobile", "tablet"]}
      stack
      valueFormatter={(v) => `${v} sessions`}
    />
  );
}
```

With `stack`, the three areas stack and the top shows the total per hour.

### `CartesianChartProps` — reference

| Prop             | Type                        | Default                | What it does                                                                  |
| ---------------- | --------------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| `data`           | `ChartData`                 | —                      | Rows to plot (array of objects `key → string \| number`).                    |
| `index`          | `string`                    | —                      | Row key used for the X axis (cartesian) or angle axis (radar).               |
| `categories`     | `string[]`                  | —                      | Row keys to plot, one series each.                                           |
| `colors`         | `string[]`                  | `--tempest-chart-*` tokens | Series colors, cycled per category.                                          |
| `height`         | `number`                    | `300`                  | Chart height in pixels.                                                      |
| `width`          | `number`                    | —                      | Fixed width in px. When set, bypasses the `ResponsiveContainer`.            |
| `stack`          | `boolean`                   | `false`                | Stacks the series on a shared `stackId`. Area and Bar only.                  |
| `showLegend`     | `boolean`                   | `true`                 | Renders the legend.                                                          |
| `showGrid`       | `boolean`                   | `true`                 | Renders the cartesian grid.                                                  |
| `showTooltip`    | `boolean`                   | `true`                 | Renders the tooltip.                                                         |
| `valueFormatter` | `(value: number) => string` | —                      | Formats numeric values in the tooltip and on the Y axis.                     |
| `labels`         | `Record<string, string>`    | —                      | Each series' name in the legend and tooltip, keyed by `categories` entry.    |
| `yAxisWidth`     | `number \| "auto"`          | `"auto"`               | Y axis width in px, or `"auto"` to fit the widest label. Not on Radar.        |
| `yAxisFormatter` | `(value: number) => string` | `valueFormatter`       | Formats the Y axis labels only. Not on Radar.                                |
| `xAxisFormatter` | `(value: string \| number) => string` | —            | Formats the X axis labels from the raw `index` value. Not on Radar.          |
| `tooltipLabelFormatter` | `(value: string \| number) => string` | `xAxisFormatter` | Formats the tooltip header. Not on Radar.                           |
| `referenceLines` | `ChartReferenceLine[]`      | —                      | Horizontal lines at fixed values (target, ceiling). Not on Radar.            |
| `seriesStyle`    | `Record<string, ChartSeriesStyle>` | —               | Stroke per series (`dashed`, `strokeWidth`). Area and Line only.             |
| `loading`        | `boolean`                   | `false`                | Shows a skeleton at the chart's height.                                      |
| `emptyState`     | `ReactNode`                 | `EmptyState` with i18n text | What to show when `data` is empty.                                      |
| `className`      | `string`                    | —                      | Extra class name applied to the chart wrapper.                              |

`ChartData = Array<Record<string, string | number>>` — each row maps a column key
to a label (string) or value (number).

!!! tip "One series, or many"
    `categories` is an array, so you decide how many series you want. Just one
    (`categories={["income"]}`) draws a simple chart; several draw comparative
    series, each picking the next color in the palette.

### Series label apart from the data key (`labels`)

The legend and the tooltip show the **series name**, which by default is the key
itself (`"done"`). To translate it, pass `labels` — a key → text map. The data
keeps the keys the API sent:

```tsx
import { BarChart } from "tempest-react-sdk/charts";

const week = [
    { day: "Mon", done: 34, noShow: 3 },
    { day: "Tue", done: 29, noShow: 5 },
];

export function Appointments({ t }: { t: (key: string) => string }) {
    return (
        <BarChart
            data={week}
            index="day"
            categories={["done", "noShow"]}
            labels={{ done: t("series.done"), noShow: t("series.noShow") }}
            stack
        />
    );
}
```

A category with no entry in `labels` shows its key. It applies to `AreaChart`,
`BarChart`, `LineChart` and `RadarChart`. `PieChart` does not need it: each
slice's name already comes from the `index` column.

### Value axis: width and format

With no setup, the Y axis **fits its widest label** (`yAxisWidth="auto"`). It
used to reserve a fixed 60 px, and `"R$ 50.000"` lost its first 10 px — at any
screen width, not only on phones (measured in Chromium, #740).

A long label takes room from the plot on a phone. For the axis, use a short
format in `yAxisFormatter`; the tooltip keeps the exact value from
`valueFormatter`:

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCompact = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
});

const months = [
    { month: "Oct", total: 164750 },
    { month: "Nov", total: 186430 },
];

export function Revenue() {
    return (
        <LineChart
            data={months}
            index="month"
            categories={["total"]}
            valueFormatter={(v) => brl.format(v)}
            yAxisFormatter={(v) => brlCompact.format(v)}
        />
    );
}
```

The axis shows `R$ 186 mil`; the tooltip, `R$ 186.430,00`. To line up the plot
areas of stacked charts, pin the width with a number (`yAxisWidth={72}`).

### Time series: X axis, reference line and per-series style

A latency panel has a timestamp on the X axis, a target to mark, and a maximum
series that should not dominate p50 and p95. Keep the timestamp **numeric** in the
data (epoch ms) and format it at the edge:

- `xAxisFormatter` formats the X axis labels — short, because room is scarce;
- `tooltipLabelFormatter` formats the tooltip header — complete, with the date.
  Without it, the tooltip uses `xAxisFormatter`;
- `referenceLines` draws horizontal lines at fixed values;
- `seriesStyle` makes a series dashed or thinner, and the legend follows.

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const time = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" });
const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "short", timeStyle: "short" });

const start = Date.UTC(2026, 11, 21, 9);
const latency = [0, 1, 2, 3, 4, 5].map((h) => ({
    at: start + h * 3_600_000,
    p50: 120 + h * 8,
    p95: 260 + h * 15,
    max: 410 + h * 30,
}));

export function LatencyPanel() {
    return (
        <LineChart
            data={latency}
            index="at"
            categories={["p50", "p95", "max"]}
            labels={{ p50: "p50", p95: "p95", max: "Max" }}
            valueFormatter={(v) => `${v} ms`}
            xAxisFormatter={(v) => time.format(Number(v))}
            tooltipLabelFormatter={(v) => dateTime.format(Number(v))}
            referenceLines={[{ y: 300, label: "p95 target" }]}
            seriesStyle={{ max: { dashed: true, strokeWidth: 1 } }}
        />
    );
}
```

`ChartReferenceLine` is `{ y, label?, color?, dashed? }`:

- **dashed by default** (`dashed: false` for a solid line), so it never reads as
  a series;
- **theme color by default**: the line and its label come from
  `--tempest-chart-axis`, re-read when the theme flips. `color` takes a literal
  color — as with `colors`, `var(...)` does not work, because recharts writes an
  SVG attribute. The label always stays in the axis token, even with `color`: a
  series color as text fails the 4.5:1 contrast floor;
- **always visible**: the Y axis grows to include the line. recharts' default
  drops a line outside the data's range, and a target the data never reached is
  exactly the one the reader needs to see.

`ChartSeriesStyle` is `{ dashed?, strokeWidth?, curveType? }`. The dashed series gets a dashed
stroke in the legend instead of the default icon — it is the only recharts icon
that draws the series' dash. Applies to `LineChart` and `AreaChart`; `BarChart`
has no stroke.

For discrete non-negative count series (where `monotone` can visually dip below
zero next to a zero point, #991), combine:

- `curveType="linear"` or `"stepAfter"` (default `"monotone"`), also supported
  per series via `seriesStyle`;
- `showDots` on `LineChart` (default `false`) to mark each data point;
- `animation={false}` on `LineChart` and `AreaChart` to disable the entrance
  animation (`isAnimationActive`);
- `xAxisInterval` (e.g. `0` or `"preserveStartEnd"`) and `xAxisPadding` (e.g.
  `{ left: 16, right: 16 }` or `"gap"`) on `LineChart`, `AreaChart` and
  `BarChart` to keep edge ticks from being dropped;
- `yAxisAllowDecimals={false}` and `yAxisDomain={[0, "auto"]}` on `LineChart`,
  `AreaChart` and `BarChart` to lock the Y axis to non-negative integers.

## Loading and empty

With `data=[]`, recharts draws the axis line, the grid and the legend with nothing
inside — it looks like a broken chart. All five charts handle both states:

- `loading` swaps the chart for a skeleton **at the same height** (and the same
  width, when `width` is fixed), so nothing below it jumps when the data arrives.
  It wins over the empty state.
- With empty `data`, the `emptyState` shows up — in a box of the same height.
  Without the prop, an `EmptyState` with the `tempest.charts.empty` i18n text:
  "Sem dados para exibir" in pt-BR, "No data to display" in English.

```tsx
import { BarChart } from "tempest-react-sdk/charts";

type Row = {
    day: string;
    orders: number;
};

export function WeeklyOrders({ rows, isLoading }: { rows: Row[]; isLoading: boolean }) {
    return (
        <BarChart
            data={rows}
            index="day"
            categories={["orders"]}
            height={240}
            loading={isLoading}
            emptyState={<p>No orders in this period.</p>}
        />
    );
}
```

The ternary every page used to repeat
(`isLoading ? <Skeleton /> : data.length ? <BarChart /> : <EmptyState />`) fits in
the two props. The skeleton announces `role="status"` labelled with
`tempest.charts.loading` ("Carregando gráfico" / "Loading chart").

## PieChart

`PieChart` has a different data shape: **one row per slice**. Instead of
`categories`, you say which key holds the **value** (`category`) and which holds
the **label** (`index`).

```tsx
import { PieChart } from "tempest-react-sdk/charts";

const plans = [
  { plan: "Free", users: 4200 },
  { plan: "Pro", users: 1800 },
  { plan: "Business", users: 600 },
  { plan: "Enterprise", users: 120 },
];

export function PlanDistribution() {
  return (
    <PieChart
      data={plans}
      category="users"
      index="plan"
      donut
      valueFormatter={(v) => `${v.toLocaleString("en-US")} users`}
    />
  );
}
```

Each row becomes a slice colored by the next palette color. With `donut`, the
center is hollow (60% inner radius) — great for putting a total in the middle.

### `PieChartProps` — reference

| Prop             | Type                        | Default                | What it does                                                       |
| ---------------- | --------------------------- | ---------------------- | ----------------------------------------------------------------- |
| `data`           | `ChartData`                 | —                      | Rows to plot, one slice each.                                     |
| `category`       | `string`                    | —                      | Row key holding the slice's numeric **value**.                   |
| `index`          | `string`                    | —                      | Row key holding the slice's **name/label**.                      |
| `colors`         | `string[]`                  | `--tempest-chart-*` tokens | Slice colors, cycled per slice.                                  |
| `height`         | `number`                    | `300`                  | Chart height in pixels.                                          |
| `width`          | `number`                    | —                      | Fixed width in px. When set, bypasses the `ResponsiveContainer`. |
| `donut`          | `boolean`                   | `false`                | Renders as a donut (non-zero inner radius) instead of a full pie.|
| `showLegend`     | `boolean`                   | `true`                 | Renders the legend.                                              |
| `showTooltip`    | `boolean`                   | `true`                 | Renders the tooltip.                                             |
| `valueFormatter` | `(value: number) => string` | —                      | Formats numeric values in the tooltip.                          |
| `loading`        | `boolean`                   | `false`                | Shows a skeleton at the chart's height.                          |
| `emptyState`     | `ReactNode`                 | `EmptyState` with i18n text | What to show when `data` is empty.                          |
| `className`      | `string`                    | —                      | Extra class name applied to the wrapper.                        |

!!! note "`PieChart` has no `showGrid` or `stack`"
    A pie has no cartesian grid and no stacking — those cartesian-family props
    simply don't exist here.

## RadarChart

`RadarChart` reuses `CartesianChartProps` (same signature as Area/Bar/Line), but
plots polygons on a radial axis: `index` becomes the **angle axis** (the
vertices) and each `categories` entry becomes one polygon.

```tsx
import { RadarChart } from "tempest-react-sdk/charts";

const skills = [
  { attribute: "Speed", team_a: 80, team_b: 65 },
  { attribute: "Defense", team_a: 70, team_b: 90 },
  { attribute: "Attack", team_a: 95, team_b: 75 },
  { attribute: "Stamina", team_a: 60, team_b: 85 },
  { attribute: "Technique", team_a: 88, team_b: 80 },
];

export function TeamComparison() {
  return (
    <RadarChart
      data={skills}
      index="attribute"
      categories={["team_a", "team_b"]}
      valueFormatter={(v) => `${v} pts`}
    />
  );
}
```

Two overlaid polygons compare `team_a` and `team_b` on each attribute — perfect
for comparing multi-dimensional profiles.

!!! note "`RadarChart` ignores `showGrid` and `stack`"
    The radar always draws its own `PolarGrid` (there's no `showGrid`), and it
    doesn't stack series (`stack` is ignored). `showLegend`/`showTooltip`/
    `colors`/`valueFormatter` work as usual.

## Colors and theming

**You do not have to do anything:** series colors come from the theme tokens
`--tempest-chart-1` … `--tempest-chart-8` by default. Rebranding with
`createTheme({ chart: [...] })` moves the charts along, and flipping to dark swaps
in the lightened palette — with no prop on the chart at all.

```css
/* what the SDK already defines (colors.css) */
:root {
  --tempest-chart-1: #2563eb; /* blue   */
  --tempest-chart-2: #16a34a; /* green  */
  --tempest-chart-3: #f59e0b; /* amber  */
  --tempest-chart-4: #7c3aed; /* violet */
  --tempest-chart-5: #ec4899; /* pink   */
  --tempest-chart-6: #06b6d4; /* cyan   */
  --tempest-chart-7: #ea580c;
  --tempest-chart-8: #0f766e;
}
```

!!! warning "A 6-color palette must not become 8"
    If you define only `chart-1..6`, the reader would keep walking into the SDK's
    built-in `--tempest-chart-7`/`-8` and a 7-series chart would come out with a
    mixed palette — 6 brand colors plus 2 leftovers. That is what
    `--tempest-chart-count` is for: `createTheme` writes how many colors the theme
    owns and `resolveChartColors` stops there. Setting tokens by hand, declare it:

    ```css
    :root {
      --tempest-chart-1: #0f766e;
      --tempest-chart-2: #f97316;
      --tempest-chart-count: 2;
    }
    ```

Override them in your own CSS, or generate them with the theme factory:

```tsx
import { applyTheme, createTheme } from "tempest-react-sdk";

applyTheme(createTheme({
  primary: "#0f766e",
  chart: ["#0f766e", "#f97316", "#9333ea"],
}));
```

!!! danger "`colors={["var(--my-token)"]}` does **not** work"
    Recharts applies color as an SVG **presentation attribute** (`fill="…"`), and
    no browser substitutes `var()` there — a custom property is only resolved in a
    CSS **declaration**. A `var()` passed through `colors` renders as an invalid
    color (invisible series).

    That is why the SDK **reads the tokens** via `getComputedStyle` and hands
    literal colors to recharts. If you need one of your own tokens in JS, take the
    same route:

    ```tsx
    import { readThemeToken } from "tempest-react-sdk";

    const brand = readThemeToken("--my-brand"); // "#0f766e"
    ```

For one specific chart, `colors` still wins over everything — it is the escape
hatch, cycled by series (or slice) index:

```tsx
import { BarChart, DEFAULT_CHART_COLORS } from "tempest-react-sdk/charts";

export function SalesWithBrandColors() {
  return (
    <BarChart
      data={sales}
      index="month"
      categories={["store_a", "store_b", "store_c"]}
      colors={["#0f766e", "#f97316", "#9333ea"]}
    />
  );
}

// Tweak just the first color and keep the rest of the fallback:
const myPalette = ["#e11d48", ...DEFAULT_CHART_COLORS.slice(1)];
```

`DEFAULT_CHART_COLORS` is the **fallback**, used when the tokens are not
readable: no `styles.css` imported, outside a browser (tests, a build script), or
a page that dropped the tokens.

### Resolving tokens yourself

```tsx
import { resolveChartColors, useChartColors } from "tempest-react-sdk/charts";

// inside a component — re-resolves when the theme flips
const colors = useChartColors();

// outside React (canvas, image export, custom tooltip)
const palette = resolveChartColors();
```

`useChartColors` observes the `data-tempest-theme` attribute and re-resolves on a
theme switch; passing an explicit array short-circuits the hook (no observer is
created). Need the grid/axis color outside React? `resolveChartChrome("grid" | "axis")`.

!!! tip "Theming one section"
    Both accept an element: `useChartColors(undefined, sectionRef.current)`
    resolves the tokens of **that** subtree, so a section carrying its own theme
    paints its charts with its own palette.

### Axis, grid and tooltip

Axis text, axis lines and the grid come from `--tempest-chart-axis` and
`--tempest-chart-grid`; the tooltip comes from `--tempest-surface`,
`--tempest-border` and `--tempest-text`; the legend text, from `--tempest-text-muted`.
In both themes, with no prop at all. ✅

| Part | Token | Light | Dark |
| --- | --- | --- | --- |
| axis text and line | `--tempest-chart-axis` → `--tempest-text-subtle` | 4.97:1 on `bg` | 5.19:1 on `bg` |
| grid | `--tempest-chart-grid` → `--tempest-border` | hairline | hairline |
| tooltip box | `--tempest-surface` + `--tempest-border` | | |
| tooltip text | `--tempest-text` | 16.85:1 | 16.14:1 |
| legend text | `--tempest-text-muted` (the icon keeps the series color) | 7.69:1 | 9.11:1 |

Contrast measured on 0.101.0 + #766, headless Chromium over the built gallery
(section `#ex-chart-labels-axis`, `transition` off, 1280 and 390 px), reading
`getComputedStyle` of the text and of the effective background.

!!! info "Why the tooltip does not paint each row in its series color"
    Recharts' default writes each tooltip row in the series color. As text, a
    series color does not pass: the palette is tuned for marks (3:1), not for
    text (4.5:1). The row still names the series; the color stays on the legend
    icon and in the chart itself.

Building a recharts chart by hand? Use the same pieces:

```tsx
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_TOOLTIP_STYLES, useChartChrome } from "tempest-react-sdk/charts";

export function CustomChart({ data }: { data: Array<{ month: string; total: number }> }) {
  const chrome = useChartChrome();
  return (
    <LineChart width={480} height={240} data={data}>
      <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} />
      <XAxis dataKey="month" stroke={chrome.axis} tick={{ fill: chrome.axis }} />
      <YAxis stroke={chrome.axis} tick={{ fill: chrome.axis }} />
      <Tooltip {...CHART_TOOLTIP_STYLES} cursor={{ stroke: chrome.axis }} />
      <Line dataKey="total" />
    </LineChart>
  );
}
```

`useChartChrome` re-resolves on a theme switch, like `useChartColors`, and takes
the same scope element. `CHART_TOOLTIP_STYLES` uses `var()` directly: the tooltip
is HTML, not SVG, so the token resolves there.

## Continuous scales: magnitude and polarity

The 8 series colors encode **identity** — which series is which. A heatmap or a
choropleth encodes **how much**, and that is a different job: it needs *one* hue
stepped by lightness, not eight hues.

```tsx
import { sequentialScale, divergingScale, scaleSteps } from "tempest-react-sdk";

const color = sequentialScale({ min: 0, max: 250 });
<rect fill={color(value)} />;

// Polarity: variance against a target
const variance = divergingScale({ min: 80, max: 130, center: 100 });
<rect fill={variance(actual)} />;
```

| Export                  | What it does                                              |
| ----------------------- | --------------------------------------------------------- |
| `sequentialScale`       | `{ min, max, ordinal? }` → `(value) => color`             |
| `divergingScale`        | `{ min, max, center? }` → `(value) => color`               |
| `scaleSteps`            | Every step in order, for building the legend               |
| `SEQUENTIAL_STEP_COUNT` | `7`                                                       |
| `DIVERGING_STEP_COUNT`  | `9` (1–4 cool · 5 neutral · 6–9 warm)                     |
| `ORDINAL_START_STEP`    | `3` — first step that clears 2:1 on the surface            |

!!! info "They ship on the root entry, not behind `/charts`"
    They are pure token math with **no recharts dependency**. The things that need
    them most — a `/br` choropleth, a hand-rolled heatmap — have no reason to install
    recharts. Measured cost: **365 B brotli** importing from the root. `/charts`
    re-exports them only for discoverability.

!!! tip "They return a token, not a hex"
    The result is `var(--tempest-chart-sequential-4)`. A heatmap painted once follows
    the theme — including dark mode, whose steps are **selected** for the dark surface
    rather than flipped from the light ones.

!!! warning "Sequential lets zero recede; ordinal must not"
    On a **sequential** scale the lightest step disappears into the surface on
    purpose: that is what "almost nothing" should look like on a heatmap. On an
    **ordinal** one — funnel stages, tiers, bands — every step is a mark someone has
    to see, and an invisible step is lost data. Pass `ordinal: true` and the scale
    starts at step 3.

    ```tsx
    sequentialScale({ min: 0, max: 4, ordinal: true }); // uses 3..7
    ```

!!! check "Each diverging arm scales against its own range"
    On an asymmetric domain (−5 to +80) the negatives still use the whole cool arm.
    Scaling both arms by the wider one — the easy mistake — would collapse every
    negative into the step next to the midpoint and hide the sign entirely.

!!! danger "The diverging midpoint is grey, never a hue"
    A coloured midpoint reads as a **third category** instead of "no deviation", which
    is the one thing a diverging scale exists to show. That is why token 5 is neutral
    in both modes.

!!! note "A continuous scale needs a legend"
    Without a ramp labelled at its ends, nobody can turn a colour back into a number.
    That is what `scaleSteps` is for:

    ```tsx
    <div style={{ display: "flex" }}>
      {scaleSteps("sequential").map((color) => (
        <span key={color} style={{ background: color, width: 20, height: 10 }} />
      ))}
    </div>
    <span>0</span> … <span>250</span>
    ```

### How the ramps were built

They were not picked by eye. The steps are **computed** in OKLCH with evenly spaced
lightness, so an equal step of data looks like an equal step of colour — which does
not happen when you space in RGB. Chroma follows a dome: the ends stay believable and
the middle carries the hue.

Each ramp was validated by script in both modes: monotone lightness, adjacent gaps
≥ 0.06, a single hue, and the end nearest the surface clearing 2:1 in the ordinal
slice. `createTheme` rebuilds both scales from the brand hue (using the theme's
`danger` as the warm pole, so "warm" and "bad" do not disagree on screen), so
rebranding moves the heatmap too instead of leaving it in the SDK's blue.

## Responsive by default, fixed when needed

By default, each chart **stretches to its parent's width** via a recharts
`ResponsiveContainer` — you only control the `height`. That's what you want in
almost any dashboard: the width follows the column.

```tsx
// Fluid width (fills the container), fixed 300px height (default).
<LineChart data={data} index="day" categories={["value"]} />
```

But there are cases where you need a **fixed, deterministic** width: snapshot
tests, server-side rendering (SSR), exporting an exact-size PNG. Then you pass
`width`:

```tsx
// Fixed 600px width — no ResponsiveContainer.
<LineChart data={data} index="day" categories={["value"]} width={600} height={300} />
```

!!! warning "`width` turns off the `ResponsiveContainer`"
    When you set `width`, the chart renders at **that exact width** and is **not**
    wrapped in a `ResponsiveContainer`. This is intentional: the
    `ResponsiveContainer` measures the parent on the client and doesn't work well
    in SSR/jsdom, where there's no computed layout. For a normal page in the
    browser, **omit** `width` and let it fill the parent.

## Recap

- Import the charts from **`tempest-react-sdk/charts`** — a dedicated subpath.
  `recharts` is an **optional** peer dep: run `npm i recharts` in the app that
  uses charts. Apps that don't import from there pay no weight (same "caller
  injects the heavy dep" pattern as the telemetry/flags adapters).
- `AreaChart`, `BarChart`, and `LineChart` share `CartesianChartProps`: `data` +
  `index` (X axis) + `categories` (series). `stack` stacks in Area/Bar;
  `LineChart` does not take it.
- `labels` names the series without changing the data keys; the Y axis fits its
  widest label and `yAxisFormatter` formats the axis only.
- `xAxisFormatter` and `tooltipLabelFormatter` format the X axis and the tooltip
  header from the raw value (epoch ms included); `referenceLines` marks targets
  and `seriesStyle` makes a series dashed or thinner.
- `loading` shows a skeleton and empty `data` shows the `emptyState` (or the
  default `EmptyState`, with i18n text), both at the chart's height.
- `PieChart` uses `category` (value) + `index` (label), one row per slice, with
  optional `donut`.
- `RadarChart` reuses `CartesianChartProps` (`index` = angle axis); ignores
  `showGrid`/`stack`.
- Axis, grid and tooltip follow the theme (`--tempest-chart-axis`, `--tempest-chart-grid`,
  `--tempest-surface`); in a hand-built recharts chart, use `useChartChrome` and
  `CHART_TOOLTIP_STYLES`.
- `DEFAULT_CHART_COLORS` is the default palette (6 colors); override it via the
  `colors` prop, cycled per series/slice.
- Without `width`, the chart is **responsive** (stretches to the parent via
  `ResponsiveContainer`, you control `height`). With `width`, it renders at a
  **fixed** size without a `ResponsiveContainer` — handy for tests/SSR.
