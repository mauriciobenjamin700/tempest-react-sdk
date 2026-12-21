import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/i18n";
import { AreaChart } from "./AreaChart";
import { BarChart } from "./BarChart";
import { LineChart } from "./LineChart";
import { PieChart } from "./PieChart";
import { RadarChart } from "./RadarChart";
import type { ChartData, ChartStateProps } from "./types";

const rows: ChartData = [
    { month: "Jan", sales: 10 },
    { month: "Feb", sales: 20 },
];

type Factory = (data: ChartData, state: ChartStateProps & { width?: number }) => ReactElement;

const CHARTS: Array<[string, Factory]> = [
    [
        "AreaChart",
        (data, state) => (
            <AreaChart data={data} index="month" categories={["sales"]} height={240} {...state} />
        ),
    ],
    [
        "BarChart",
        (data, state) => (
            <BarChart data={data} index="month" categories={["sales"]} height={240} {...state} />
        ),
    ],
    [
        "LineChart",
        (data, state) => (
            <LineChart data={data} index="month" categories={["sales"]} height={240} {...state} />
        ),
    ],
    [
        "RadarChart",
        (data, state) => (
            <RadarChart data={data} index="month" categories={["sales"]} height={240} {...state} />
        ),
    ],
    [
        "PieChart",
        (data, state) => (
            <PieChart data={data} index="month" category="sales" height={240} {...state} />
        ),
    ],
];

describe.each(CHARTS)("%s — empty and loading states", (_name, chart) => {
    it("shows the empty state instead of axes, grid and legend when data is empty", () => {
        const { container } = render(chart([], { width: 400 }));
        expect(screen.getByText("Sem dados para exibir")).toBeInTheDocument();
        expect(container.querySelector("svg.recharts-surface")).toBeNull();
        expect(container.querySelector(".recharts-legend-wrapper")).toBeNull();
    });

    it("gives the empty box the chart's height, clipped, so nothing below it moves", () => {
        const { container } = render(chart([], {}));
        expect((container.firstElementChild as HTMLElement).style.height).toBe("240px");
        expect((container.firstElementChild as HTMLElement).style.overflow).toBe("hidden");
    });

    it("renders the caller's emptyState in place of the default", () => {
        render(chart([], { emptyState: <p>Sem vendas no período</p> }));
        expect(screen.getByText("Sem vendas no período")).toBeInTheDocument();
        expect(screen.queryByText("Sem dados para exibir")).toBeNull();
    });

    it("reads the default text in English under an en provider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                {chart([], { width: 400 })}
            </I18nProvider>,
        );
        expect(screen.getByText("No data to display")).toBeInTheDocument();
    });

    it("lets the app's catalog replace the default text", () => {
        render(
            <I18nProvider
                locale="es"
                messages={{ es: { "tempest.charts.empty": "Sin datos para mostrar" } }}
                storageKey={null}
            >
                {chart([], { width: 400 })}
            </I18nProvider>,
        );
        expect(screen.getByText("Sin datos para mostrar")).toBeInTheDocument();
    });

    it("shows a skeleton at the chart's height while loading, even over data", () => {
        const { container } = render(chart(rows, { loading: true }));
        const status = screen.getByRole("status", { name: "Carregando gráfico" });
        expect(status).toHaveAttribute("aria-busy", "true");
        const skeleton = status.firstElementChild as HTMLElement;
        expect(skeleton.style.height).toBe("240px");
        expect(skeleton.style.width).toBe("100%");
        expect(container.querySelector("svg.recharts-surface")).toBeNull();
    });

    it("keeps a fixed width on the skeleton", () => {
        render(chart(rows, { loading: true, width: 400 }));
        const skeleton = screen.getByRole("status").firstElementChild as HTMLElement;
        expect(skeleton.style.width).toBe("400px");
    });

    it("prefers the skeleton over the empty state while loading", () => {
        render(chart([], { loading: true }));
        expect(screen.getByRole("status")).toBeInTheDocument();
        expect(screen.queryByText("Sem dados para exibir")).toBeNull();
    });

    it("draws the chart once loading ends with rows", () => {
        const { container } = render(chart(rows, { loading: false, width: 400 }));
        expect(container.querySelector("svg.recharts-surface")).not.toBeNull();
        expect(screen.queryByRole("status", { name: "Carregando gráfico" })).toBeNull();
    });
});
