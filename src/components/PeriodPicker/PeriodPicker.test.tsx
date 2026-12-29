import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/I18nProvider";
import {
    addCalendarDays,
    CALENDAR_PERIOD_PRESETS,
    formatIsoDateRange,
    PeriodPicker,
    resolveCalendarPreset,
    todayInTimezone,
} from "./index";

describe("period-math (#992)", () => {
    it("computes the civil day in the requested IANA timezone regardless of host offset", () => {
        const instant = new Date("2026-12-22T01:30:00Z");
        expect(todayInTimezone(instant, "UTC")).toBe("2026-12-22");
        expect(todayInTimezone(instant, "America/Sao_Paulo")).toBe("2026-12-21");
        expect(todayInTimezone(instant, "Asia/Tokyo")).toBe("2026-12-22");
    });

    it("adds and subtracts calendar days in pure UTC across month, year and leap boundaries", () => {
        expect(addCalendarDays("2024-02-28", 1)).toBe("2024-02-29");
        expect(addCalendarDays("2024-02-28", 2)).toBe("2024-03-01");
        expect(addCalendarDays("2026-01-01", -1)).toBe("2025-12-31");
    });

    it("resolves yesterday, last_7_days, current_month and last_month presets", () => {
        expect(resolveCalendarPreset("yesterday", "2026-12-22")).toEqual({
            start: "2026-12-21",
            end: "2026-12-21",
        });
        expect(resolveCalendarPreset("last_7_days", "2026-12-22")).toEqual({
            start: "2026-12-16",
            end: "2026-12-22",
        });
        expect(resolveCalendarPreset("current_month", "2026-12-22")).toEqual({
            start: "2026-12-01",
            end: "2026-12-22",
        });
        expect(resolveCalendarPreset("last_month", "2026-01-15")).toEqual({
            start: "2025-12-01",
            end: "2025-12-31",
        });
        expect(resolveCalendarPreset("last_month", "2024-03-10")).toEqual({
            start: "2024-02-01",
            end: "2024-02-29",
        });
    });

    it("formats date ranges and collapses identical start/end into a single day", () => {
        expect(formatIsoDateRange("2026-12-16", "2026-12-22")).toBe("16/12/2026 a 22/12/2026");
        expect(formatIsoDateRange("2026-12-22", "2026-12-22")).toBe("22/12/2026");
        expect(formatIsoDateRange("2026-12-16", "2026-12-22", "en-US")).toBe(
            "12/16/2026 to 12/22/2026",
        );
    });
});

describe("PeriodPicker (#992)", () => {
    it("switches presets and hides custom inputs unless preset is custom", async () => {
        const user = userEvent.setup();
        const onPreset = vi.fn();

        render(
            <PeriodPicker
                preset="last_7_days"
                start="2026-12-16"
                end="2026-12-22"
                timeZone="America/Sao_Paulo"
                presets={CALENDAR_PERIOD_PRESETS}
                onPreset={onPreset}
                onCustomChange={vi.fn()}
            />,
        );

        expect(screen.queryByLabelText("Data inicial")).not.toBeInTheDocument();
        await user.click(screen.getByRole("radio", { name: "Mês atual" }));
        expect(onPreset).toHaveBeenCalledWith("current_month");
    });

    it("renders two date inputs without max attribute in custom mode and highlights API errors per field", () => {
        const onCustomChange = vi.fn();
        render(
            <PeriodPicker
                preset="custom"
                start="2026-12-16"
                end="2026-12-30"
                invalidField="end"
                invalidMessage="Data final não pode ser futura"
                idPrefix="engagement"
                onPreset={vi.fn()}
                onCustomChange={onCustomChange}
            />,
        );

        const startInput = screen.getByLabelText("Data inicial") as HTMLInputElement;
        const endInput = screen.getByLabelText("Data final") as HTMLInputElement;
        expect(startInput.id).toBe("engagement-start");
        expect(endInput.id).toBe("engagement-end");
        expect(startInput.hasAttribute("max")).toBe(false);
        expect(endInput.hasAttribute("max")).toBe(false);
        expect(startInput).toHaveAttribute("aria-invalid", "false");
        expect(endInput).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByText("Data final não pode ser futura")).toBeInTheDocument();

        fireEvent.change(startInput, { target: { value: "2026-12-10" } });
        expect(onCustomChange).toHaveBeenCalledWith({
            start: "2026-12-10",
            end: "2026-12-30",
        });
    });

    it("localizes built-in labels through I18nProvider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <PeriodPicker
                    preset="custom"
                    start="2026-12-16"
                    end="2026-12-22"
                    onPreset={vi.fn()}
                    onCustomChange={vi.fn()}
                />
            </I18nProvider>,
        );

        expect(screen.getByRole("radio", { name: "Last 7 days" })).toBeInTheDocument();
        expect(screen.getByLabelText("Start date")).toBeInTheDocument();
        expect(screen.getByLabelText("End date")).toBeInTheDocument();
    });
});
