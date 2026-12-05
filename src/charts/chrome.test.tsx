import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { AreaChart } from "./AreaChart";
import { BarChart } from "./BarChart";
import { CHART_TOOLTIP_STYLES, useChartChrome } from "./chrome";
import { LineChart } from "./LineChart";
import { RadarChart } from "./RadarChart";
import type { ChartData } from "./types";

const data: ChartData = [
    { month: "Jan", sales: 10 },
    { month: "Feb", sales: 20 },
    { month: "Mar", sales: 15 },
];

function setChrome(grid: string, axis: string): void {
    document.documentElement.style.setProperty("--tempest-chart-grid", grid);
    document.documentElement.style.setProperty("--tempest-chart-axis", axis);
}

afterEach(() => {
    document.documentElement.removeAttribute("style");
    document.documentElement.removeAttribute("data-tempest-theme");
});

const CARTESIAN: ReadonlyArray<[string, () => ReactElement]> = [
    [
        "BarChart",
        () => (
            <BarChart data={data} index="month" categories={["sales"]} width={400} height={300} />
        ),
    ],
    [
        "LineChart",
        () => (
            <LineChart data={data} index="month" categories={["sales"]} width={400} height={300} />
        ),
    ],
    [
        "AreaChart",
        () => (
            <AreaChart data={data} index="month" categories={["sales"]} width={400} height={300} />
        ),
    ],
];

describe.each(CARTESIAN)("%s chrome", (_name, chart) => {
    it("paints axis text, axis lines and grid from the theme tokens instead of recharts' greys", () => {
        setChrome("#123456", "#654321");
        const { container } = render(chart());

        const ticks = container.querySelectorAll(".recharts-cartesian-axis-tick-value");
        expect(ticks.length).toBeGreaterThan(0);
        for (const tick of ticks) expect(tick.getAttribute("fill")).toBe("#654321");

        const axisLines = container.querySelectorAll(".recharts-cartesian-axis-line");
        expect(axisLines.length).toBe(2);
        for (const line of axisLines) expect(line.getAttribute("stroke")).toBe("#654321");

        const gridLines = container.querySelectorAll(".recharts-cartesian-grid line");
        expect(gridLines.length).toBeGreaterThan(0);
        for (const line of gridLines) expect(line.getAttribute("stroke")).toBe("#123456");

        expect(container.innerHTML).not.toContain("#666");
        expect(container.innerHTML).not.toContain("#ccc");
    });

    it("re-paints the axis when the theme flips", async () => {
        setChrome("#123456", "#aaaaaa");
        const { container } = render(chart());

        await act(async () => {
            setChrome("#222222", "#bbbbbb");
            document.documentElement.setAttribute("data-tempest-theme", "dark");
        });

        const tick = container.querySelector(".recharts-cartesian-axis-tick-value");
        expect(tick?.getAttribute("fill")).toBe("#bbbbbb");
    });
});

describe("RadarChart chrome", () => {
    it("paints the polar grid and both axes from the theme tokens", () => {
        setChrome("#123456", "#654321");
        const { container } = render(
            <RadarChart
                data={data}
                index="month"
                categories={["sales"]}
                width={400}
                height={300}
            />,
        );

        const gridLines = container.querySelectorAll(
            ".recharts-polar-grid path, .recharts-polar-grid line",
        );
        expect(gridLines.length).toBeGreaterThan(0);
        for (const line of gridLines) expect(line.getAttribute("stroke")).toBe("#123456");

        const ticks = container.querySelectorAll(
            ".recharts-polar-angle-axis-tick-value, .recharts-polar-radius-axis-tick-value",
        );
        expect(ticks.length).toBeGreaterThan(0);
        for (const tick of ticks) expect(tick.getAttribute("fill")).toBe("#654321");
    });
});

function ChromeProbe({ element }: { element?: Element | null }) {
    const chrome = useChartChrome(element);
    return <output data-testid="chrome">{`${chrome.grid} ${chrome.axis}`}</output>;
}

describe("useChartChrome", () => {
    it("falls back to the light-theme greys when no token is set", () => {
        render(<ChromeProbe />);
        expect(screen.getByTestId("chrome")).toHaveTextContent("#e4e7ec #667085");
    });

    it("resolves against a scoped element", () => {
        const host = document.createElement("div");
        host.style.setProperty("--tempest-chart-grid", "#010101");
        host.style.setProperty("--tempest-chart-axis", "#020202");
        document.body.appendChild(host);

        render(<ChromeProbe element={host} />);
        expect(screen.getByTestId("chrome")).toHaveTextContent("#010101 #020202");

        host.remove();
    });
});

describe("legend labels", () => {
    it("set the label in the muted text token and leave the series color on the icon", () => {
        const { container } = render(
            <BarChart data={data} index="month" categories={["sales"]} width={400} height={300} />,
        );

        const label = screen.getByText("sales");
        expect(label.getAttribute("style")).toContain("var(--tempest-text-muted");

        const icon = container.querySelector(".recharts-legend-item path, .recharts-legend-icon");
        expect(icon?.getAttribute("fill")).not.toContain("var(");
    });
});

describe("CHART_TOOLTIP_STYLES", () => {
    it("draws the box from the surface tokens rather than recharts' white", () => {
        expect(CHART_TOOLTIP_STYLES.contentStyle.backgroundColor).toMatch(
            /^var\(--tempest-surface,/,
        );
        expect(CHART_TOOLTIP_STYLES.contentStyle.border).toContain("var(--tempest-border,");
    });

    it("sets every row in the text token, not the series color", () => {
        expect(CHART_TOOLTIP_STYLES.labelStyle.color).toMatch(/^var\(--tempest-text,/);
        expect(CHART_TOOLTIP_STYLES.itemStyle.color).toMatch(/^var\(--tempest-text,/);
    });
});
