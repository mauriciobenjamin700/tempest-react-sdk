import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LineChart } from "./LineChart";
import type { ChartData } from "./types";

const data: ChartData = [
    { month: "Jan", sales: 10, returns: 2 },
    { month: "Feb", sales: 20, returns: 3 },
    { month: "Mar", sales: 15, returns: 1 },
];

describe("LineChart", () => {
    it("renders an svg with fixed width without throwing", () => {
        const { container } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales", "returns"]}
                width={400}
                height={300}
            />,
        );
        expect(container.querySelector("svg")).toBeTruthy();
    });

    it("shows category legend text when showLegend", () => {
        const { getByText } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales", "returns"]}
                width={400}
                height={300}
                showLegend
            />,
        );
        expect(getByText("sales")).toBeTruthy();
        expect(getByText("returns")).toBeTruthy();
    });

    it("renders a line series per category", () => {
        const { container } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales", "returns"]}
                width={400}
                height={300}
            />,
        );
        const series = container.querySelectorAll(".recharts-line");
        expect(series.length).toBe(2);
    });
});

describe("LineChart — toggles", () => {
    it("omits grid, tooltip and legend when disabled", () => {
        const { container } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales"]}
                width={400}
                showGrid={false}
                showTooltip={false}
                showLegend={false}
            />,
        );
        expect(container.querySelector(".recharts-cartesian-grid")).toBeNull();
        expect(container.querySelector(".recharts-legend-wrapper")).toBeNull();
    });

    it("formats values through valueFormatter", () => {
        const valueFormatter = vi.fn((value: number) => `${value}%`);
        render(
            <LineChart
                data={data}
                index="month"
                categories={["sales"]}
                width={400}
                valueFormatter={valueFormatter}
            />,
        );
        expect(valueFormatter).toHaveBeenCalled();
    });

    it("cycles the palette when categories outnumber colors", () => {
        const { container } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales", "returns"]}
                width={400}
                colors={["#111111"]}
            />,
        );
        expect(container.querySelector("svg")).not.toBeNull();
    });
});

describe("LineChart — responsive wrapper", () => {
    it("wraps in a ResponsiveContainer when no width is given", () => {
        const { container } = render(
            <LineChart data={data} index="month" categories={["sales"]} />,
        );
        expect(container.querySelector(".recharts-responsive-container")).not.toBeNull();
    });
});

describe("LineChart — curveType, dots, animation and axis controls (#991)", () => {
    const counts: ChartData = [
        { week: "01/12–07/12", total: 15 },
        { week: "08/12–14/12", total: 0 },
        { week: "15/12–21/12", total: 22 },
        { week: "22/12–27/12", total: 3 },
    ];

    it("draws straight segments with curveType='linear' instead of cubic bezier curves", () => {
        const { container } = render(
            <LineChart
                data={counts}
                index="week"
                categories={["total"]}
                width={400}
                height={300}
                curveType="linear"
                animation={false}
            />,
        );
        const path = container.querySelector(".recharts-line-curve");
        expect(path).not.toBeNull();
        const d = path?.getAttribute("d") ?? "";
        expect(d).toContain("L");
        expect(d).not.toContain("C");
    });

    it("allows overriding curveType per series via seriesStyle", () => {
        const { container } = render(
            <LineChart
                data={data}
                index="month"
                categories={["sales", "returns"]}
                width={400}
                height={300}
                curveType="monotone"
                seriesStyle={{ returns: { curveType: "linear" } }}
                animation={false}
            />,
        );
        const paths = [...container.querySelectorAll(".recharts-line-curve")].map(
            (el) => el.getAttribute("d") ?? "",
        );
        expect(paths[0]).toContain("C");
        expect(paths[1]).not.toContain("C");
    });

    it("renders point dots only when showDots is true", () => {
        const { container, rerender } = render(
            <LineChart
                data={counts}
                index="week"
                categories={["total"]}
                width={400}
                height={300}
                animation={false}
            />,
        );
        expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(0);

        rerender(
            <LineChart
                data={counts}
                index="week"
                categories={["total"]}
                width={400}
                height={300}
                showDots
                animation={false}
            />,
        );
        expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(counts.length);
    });

    it("keeps all category ticks visible with xAxisInterval={0} and xAxisPadding", () => {
        const { getByText } = render(
            <LineChart
                data={counts}
                index="week"
                categories={["total"]}
                width={400}
                height={300}
                xAxisInterval={0}
                xAxisPadding={{ left: 16, right: 16 }}
                animation={false}
            />,
        );
        expect(getByText("01/12–07/12")).toBeInTheDocument();
        expect(getByText("22/12–27/12")).toBeInTheDocument();
    });

    it("keeps y-axis ticks as integers within yAxisDomain when yAxisAllowDecimals={false}", () => {
        const small: ChartData = [
            { day: "Mon", total: 0 },
            { day: "Tue", total: 1 },
            { day: "Wed", total: 2 },
        ];
        const ticks: number[] = [];
        render(
            <LineChart
                data={small}
                index="day"
                categories={["total"]}
                width={400}
                height={300}
                yAxisWidth={40}
                yAxisFormatter={(value) => {
                    ticks.push(value);
                    return String(value);
                }}
                yAxisAllowDecimals={false}
                yAxisDomain={[0, "auto"]}
                animation={false}
            />,
        );
        expect(ticks.length).toBeGreaterThan(0);
        for (const tick of ticks) {
            expect(Number.isInteger(tick)).toBe(true);
            expect(tick).toBeGreaterThanOrEqual(0);
        }
    });
});
