import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/i18n/I18nProvider";
import { ComparisonStat, formatMetricValue, formatSignedPercent, trendFromChange } from "./index";

describe("metric-format helpers (#993)", () => {
    it("formats count, currency_brl, percent, ratio and null values", () => {
        expect(formatMetricValue(1240, "count")).toBe("1.240");
        expect(formatMetricValue(1234.5, "currency_brl")).toContain("1.234,50");
        expect(formatMetricValue(72.5, "percent")).toBe("72,5%");
        expect(formatMetricValue(0.42, "ratio")).toBe("0,42");
        expect(formatMetricValue(null, "count")).toBe("sem dados");
        expect(formatMetricValue(null, "count", { locale: "en-US" })).toBe("no data");
    });

    it("formats signed percentages and derives trend direction", () => {
        expect(formatSignedPercent(12.5)).toBe("+12,5%");
        expect(formatSignedPercent(-4.5)).toBe("-4,5%");
        expect(formatSignedPercent(0)).toBe("0,0%");
        expect(trendFromChange(1)).toBe("up");
        expect(trendFromChange(-0.1)).toBe("down");
        expect(trendFromChange(0)).toBe("flat");
    });
});

describe("ComparisonStat (#993)", () => {
    it("renders 'sem dados' and hides delta and previous when value is null", () => {
        render(
            <ComparisonStat
                label="Conversão"
                value={null}
                unit="percent"
                previous={12}
                changePercent={10}
            />,
        );
        expect(screen.getByText("sem dados")).toBeInTheDocument();
        expect(screen.queryByText(/\+10,0%/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Anterior:/)).not.toBeInTheDocument();
    });

    it("renders ratio with two decimals, previous value and optional source badge", () => {
        render(
            <ComparisonStat
                label="Retenção"
                value={0.42}
                unit="ratio"
                previous={0.35}
                changePercent={20}
                source={{ label: "Banco", description: "Consolidado diário", variant: "info" }}
            />,
        );
        expect(screen.getByText("0,42")).toBeInTheDocument();
        expect(screen.getByText("+20,0%")).toHaveAttribute("data-trend", "up");
        expect(screen.getByText("+20,0%")).toHaveAttribute("data-tone", "positive");
        expect(screen.getByText("Anterior: 0,35")).toBeInTheDocument();
        expect(screen.getByText("Banco")).toHaveAttribute("title", "Consolidado diário");
    });

    it("renders the snapshot badge and hides comparisons when isSnapshot is true", () => {
        render(
            <ComparisonStat
                label="Assinantes ativos"
                value={320}
                unit="count"
                previous={300}
                changePercent={6.7}
                isSnapshot
            />,
        );
        expect(screen.getByText("agora")).toBeInTheDocument();
        expect(screen.queryByText(/Anterior:/)).not.toBeInTheDocument();
        expect(screen.queryByText(/\+6,7%/)).not.toBeInTheDocument();
    });

    it("inverts delta tone without changing trend when higherIsBetter is false", () => {
        render(
            <ComparisonStat
                label="Churn"
                value={4.2}
                unit="percent"
                changePercent={1.5}
                higherIsBetter={false}
            />,
        );
        const delta = screen.getByText("+1,5%");
        expect(delta).toHaveAttribute("data-trend", "up");
        expect(delta).toHaveAttribute("data-tone", "negative");
    });

    it("localizes default copy via I18nProvider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <ComparisonStat label="Missing" value={null} unit="count" />
            </I18nProvider>,
        );
        expect(screen.getByText("no data")).toBeInTheDocument();
    });
});
