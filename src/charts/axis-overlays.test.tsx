import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { AreaChart } from "./AreaChart";
import { BarChart } from "./BarChart";
import { CHART_DASH } from "./cartesian";
import { LineChart } from "./LineChart";
import type { CartesianAxisChartProps, ChartData } from "./types";
import { toTooltipLabelFormatter } from "./types";

const T0 = Date.UTC(2026, 11, 21, 12);
const HOUR = 3_600_000;

const latency: ChartData = [0, 1, 2].map((h) => ({
    at: T0 + h * HOUR,
    p50: 10 + h,
    max: 40 + h,
}));

function hourOf(value: string | number): string {
    return `${new Date(value).getUTCHours()}h`;
}

function fullDate(value: string | number): string {
    return new Date(value).toISOString().slice(0, 16).replace("T", " ");
}

function setAxisToken(axis: string): void {
    document.documentElement.style.setProperty("--tempest-chart-axis", axis);
}

afterEach(() => {
    document.documentElement.removeAttribute("style");
    document.documentElement.removeAttribute("data-tempest-theme");
});

const CARTESIAN: Array<[string, ComponentType<CartesianAxisChartProps>]> = [
    ["AreaChart", AreaChart],
    ["BarChart", BarChart],
    ["LineChart", LineChart],
];

async function hover(container: HTMLElement): Promise<void> {
    const wrapper = container.querySelector(".recharts-wrapper");
    if (!wrapper) throw new Error("chart did not render");
    await act(async () => {
        fireEvent.mouseMove(wrapper, { clientX: 200, clientY: 150 });
    });
    await act(async () => {
        fireEvent.mouseMove(wrapper, { clientX: 201, clientY: 150 });
    });
}

describe.each(CARTESIAN)("%s — category axis", (_name, Chart) => {
    it("formats epoch-ms ticks through xAxisFormatter, keeping the data numeric", () => {
        render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                xAxisFormatter={hourOf}
            />,
        );
        expect(screen.getByText("12h")).toBeInTheDocument();
        expect(screen.getByText("14h")).toBeInTheDocument();
        expect(screen.queryByText(String(T0))).toBeNull();
    });

    it("formats the tooltip header through tooltipLabelFormatter, not the tick format", async () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                xAxisFormatter={hourOf}
                tooltipLabelFormatter={fullDate}
            />,
        );
        await hover(container);
        expect(container.querySelector(".recharts-tooltip-label")?.textContent).toBe(
            "2026-12-21 13:00",
        );
    });

    it("falls back to xAxisFormatter for the tooltip header", async () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                xAxisFormatter={hourOf}
            />,
        );
        await hover(container);
        expect(container.querySelector(".recharts-tooltip-label")?.textContent).toBe("13h");
    });
});

describe.each(CARTESIAN)("%s — reference lines", (_name, Chart) => {
    it("draws a dashed line with its label in the axis token", () => {
        setAxisToken("#654321");
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                referenceLines={[{ y: 12, label: "Meta p50" }]}
            />,
        );
        const line = container.querySelector(".recharts-reference-line-line");
        expect(line?.getAttribute("stroke")).toBe("#654321");
        expect(line?.getAttribute("stroke-dasharray")).toBe(CHART_DASH);

        const label = screen.getByText("Meta p50").closest("text");
        expect(label?.getAttribute("fill")).toBe("#654321");
    });

    it("re-paints the line and its label when the theme flips to dark", async () => {
        setAxisToken("#667085");
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                referenceLines={[{ y: 12, label: "Meta" }]}
            />,
        );
        await act(async () => {
            setAxisToken("#98a2b3");
            document.documentElement.setAttribute("data-tempest-theme", "dark");
        });
        expect(
            container.querySelector(".recharts-reference-line-line")?.getAttribute("stroke"),
        ).toBe("#98a2b3");
        expect(screen.getByText("Meta").closest("text")?.getAttribute("fill")).toBe("#98a2b3");
    });

    it("keeps a target above every value on screen by growing the value axis", () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                referenceLines={[{ y: 500, label: "Teto" }]}
            />,
        );
        expect(container.querySelector(".recharts-reference-line-line")).not.toBeNull();
        expect(screen.getByText("Teto")).toBeInTheDocument();
    });

    it("takes a solid line and a caller color when asked", () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                height={300}
                referenceLines={[{ y: 12, color: "#d92d20", dashed: false }]}
            />,
        );
        const line = container.querySelector(".recharts-reference-line-line");
        expect(line?.getAttribute("stroke")).toBe("#d92d20");
        expect(line?.hasAttribute("stroke-dasharray")).toBe(false);
    });
});

const STROKED: Array<[string, typeof LineChart | typeof AreaChart]> = [
    ["LineChart", LineChart],
    ["AreaChart", AreaChart],
];

describe.each(STROKED)("%s — seriesStyle", (_name, Chart) => {
    it("draws a dashed series with a dashed legend icon, leaving the others solid", () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50", "max"]}
                width={400}
                height={300}
                seriesStyle={{ max: { dashed: true, strokeWidth: 1 } }}
            />,
        );
        const iconOf = (series: string): Element | null | undefined =>
            [...container.querySelectorAll(".recharts-legend-item")]
                .find((item) => item.textContent === series)
                ?.querySelector(".recharts-legend-icon");
        expect(iconOf("p50")?.getAttribute("stroke-dasharray")).toBeNull();
        expect(iconOf("max")?.tagName.toLowerCase()).toBe("line");
        expect(iconOf("max")?.getAttribute("stroke-dasharray")).toBe(CHART_DASH);
    });

    it("applies the stroke width to its series only", () => {
        const { container } = render(
            <Chart
                data={latency}
                index="at"
                categories={["p50", "max"]}
                width={400}
                height={300}
                seriesStyle={{ p50: { strokeWidth: 3 } }}
            />,
        );
        const curves = container.querySelectorAll(".recharts-curve:not(.recharts-tooltip-cursor)");
        const widths = [...curves]
            .filter((curve) => curve.getAttribute("fill") === "none")
            .map((curve) => curve.getAttribute("stroke-width"));
        expect(widths).toEqual(["3", "1"]);
    });
});

describe("LineChart — stack", () => {
    it("is not part of the props: recharts' Line has no stack id to honour it", () => {
        render(
            <LineChart
                data={latency}
                index="at"
                categories={["p50"]}
                width={400}
                // @ts-expect-error -- stack was a silent no-op on lines (#928)
                stack
            />,
        );
        expect(document.querySelector(".recharts-line")).not.toBeNull();
    });
});

describe("toTooltipLabelFormatter", () => {
    it("gives recharts nothing when the caller formats nothing", () => {
        expect(toTooltipLabelFormatter()).toBeUndefined();
    });

    it("passes a header that is not a category value through untouched", () => {
        const formatter = toTooltipLabelFormatter(hourOf);
        expect(formatter?.(null)).toBeNull();
        expect(formatter?.(T0)).toBe("12h");
    });
});
