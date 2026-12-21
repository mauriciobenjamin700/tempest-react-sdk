import { useState } from "react";
import { clearIntlCache } from "@/utils/intl-cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { useUrlState } from "@/router/use-url-state";
import { I18nProvider } from "@/i18n/I18nProvider";
import { DateRangePicker, type DateRange } from "./DateRangePicker";
import { RELATIVE_RANGE_PRESETS, resolveDateRangePreset } from "./date-range-presets";
import type { DateRangeChangeDetail } from "./date-range-presets";

const EMPTY: DateRange = { start: null, end: null };
const previousTz = process.env.TZ;

afterEach(() => {
    vi.useRealTimers();
    if (previousTz === undefined) delete process.env.TZ;
    else process.env.TZ = previousTz;
    clearIntlCache();
});

function freezeAt(date: Date): void {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(date);
}

function stamp(date: Date | null): string {
    if (!date) return "-";
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
        date.getHours(),
    )}:${pad(date.getMinutes())}`;
}

function Harness({
    initial = EMPTY,
    onDetail,
    withTime,
    locale,
}: {
    initial?: DateRange;
    onDetail?: (detail: DateRangeChangeDetail) => void;
    withTime?: boolean;
    locale?: string;
}) {
    const [range, setRange] = useState<DateRange>(initial);
    return (
        <>
            <DateRangePicker
                value={range}
                onChange={(next, detail) => {
                    setRange(next);
                    onDetail?.(detail);
                }}
                presets={RELATIVE_RANGE_PRESETS}
                numberOfMonths={1}
                defaultMonth={new Date(2026, 5, 1)}
                withTime={withTime}
                locale={locale}
            />
            <output data-testid="state">
                {stamp(range.start)}…{stamp(range.end)}
            </output>
        </>
    );
}

const presetButton = (name: string) => screen.getByRole("button", { name });

describe("DateRangePicker presets", () => {
    it("emits start and end computed at the moment of the click, with the preset id", () => {
        const onDetail = vi.fn();
        freezeAt(new Date(2026, 5, 10, 14, 30));
        render(<Harness onDetail={onDetail} />);
        fireEvent.click(presetButton("Últimas 24 horas"));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-09 14:30…2026-06-10 14:30");
        expect(onDetail).toHaveBeenLastCalledWith({ preset: "24h" });

        vi.setSystemTime(new Date(2026, 5, 10, 16, 0));
        fireEvent.click(presetButton("Últimas 24 horas"));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-09 16:00…2026-06-10 16:00");
    });

    it("crosses midnight: the last hour picked at 00:30 starts the day before", () => {
        process.env.TZ = "America/Sao_Paulo";
        freezeAt(new Date(2026, 5, 10, 0, 30));
        render(<Harness />);
        fireEvent.click(presetButton("Última hora"));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-09 23:30…2026-06-10 00:30");
        expect(screen.getByRole("gridcell", { name: "9 de junho de 2026" })).toHaveAttribute(
            "aria-selected",
            "true",
        );
    });

    it("marks the clicked preset as pressed until a day is picked", () => {
        const onDetail = vi.fn();
        freezeAt(new Date(2026, 5, 10, 14, 30));
        render(<Harness onDetail={onDetail} />);
        fireEvent.click(presetButton("Últimos 7 dias"));
        expect(presetButton("Últimos 7 dias")).toHaveAttribute("aria-pressed", "true");
        expect(presetButton("Última hora")).toHaveAttribute("aria-pressed", "false");

        fireEvent.click(screen.getByRole("gridcell", { name: "20 de junho de 2026" }));
        expect(presetButton("Últimos 7 dias")).toHaveAttribute("aria-pressed", "false");
        expect(onDetail).toHaveBeenLastCalledWith({ preset: null });
    });

    it("follows the controlled `preset` prop over its own memory", () => {
        render(
            <DateRangePicker
                value={EMPTY}
                onChange={() => {}}
                presets={RELATIVE_RANGE_PRESETS}
                preset="30d"
            />,
        );
        expect(presetButton("Últimos 30 dias")).toHaveAttribute("aria-pressed", "true");
        fireEvent.click(presetButton("Última hora"));
        expect(presetButton("Última hora")).toHaveAttribute("aria-pressed", "false");
    });

    it("moves the grid to the month the range ends in when it does not fit", () => {
        freezeAt(new Date(2026, 7, 5, 9, 0));
        render(<Harness />);
        fireEvent.click(presetButton("Últimos 30 dias"));
        expect(screen.getByText("agosto de 2026")).toBeInTheDocument();
    });

    it("shows the range's first month when every month of it fits", () => {
        freezeAt(new Date(2026, 7, 5, 9, 0));
        render(
            <DateRangePicker
                value={EMPTY}
                onChange={() => {}}
                presets={RELATIVE_RANGE_PRESETS}
                defaultMonth={new Date(2026, 0, 1)}
            />,
        );
        fireEvent.click(presetButton("Últimos 30 dias"));
        expect(screen.getByText("julho de 2026")).toBeInTheDocument();
        expect(screen.getByText("agosto de 2026")).toBeInTheDocument();
    });

    it("labels the built-in presets in the locale prop and the provider's language", () => {
        const { unmount } = render(<Harness locale="en-US" />);
        expect(screen.getByRole("group", { name: "Ranges" })).toBeInTheDocument();
        expect(presetButton("Last 24 hours")).toBeInTheDocument();
        unmount();
        render(
            <I18nProvider
                locale="es"
                messages={{ es: { "tempest.dateRange.last7Days": "Últimos 7 días" } }}
                storageKey={null}
            >
                <Harness />
            </I18nProvider>,
        );
        expect(presetButton("Últimos 7 días")).toBeInTheDocument();
    });

    it("uses a custom preset's label, and its id when it has none", () => {
        render(
            <DateRangePicker
                value={EMPTY}
                onChange={() => {}}
                presets={[
                    { id: "hoje", label: "Hoje", range: (now) => ({ start: now, end: now }) },
                    { id: "q1", range: (now) => ({ start: now, end: now }) },
                ]}
            />,
        );
        expect(presetButton("Hoje")).toBeInTheDocument();
        expect(presetButton("q1")).toBeInTheDocument();
    });

    it("falls back to the id for unlabelled presets named like Object.prototype members", () => {
        render(
            <DateRangePicker
                value={EMPTY}
                onChange={() => {}}
                presets={[
                    { id: "toString", range: (now) => ({ start: now, end: now }) },
                    { id: "constructor", range: (now) => ({ start: now, end: now }) },
                ]}
            />,
        );
        expect(presetButton("toString")).toBeInTheDocument();
        expect(presetButton("constructor")).toBeInTheDocument();
    });

    it("renders no preset group without presets", () => {
        render(<DateRangePicker value={EMPTY} onChange={() => {}} />);
        expect(screen.queryByRole("group", { name: "Períodos" })).toBeNull();
    });
});

function UrlScreen() {
    const { state, set } = useUrlState({ range: "" });
    const [range, setRange] = useState<DateRange>(
        () => resolveDateRangePreset(RELATIVE_RANGE_PRESETS, state.range) ?? EMPTY,
    );
    const location = useLocation();
    return (
        <>
            <DateRangePicker
                value={range}
                onChange={(next, { preset }) => {
                    setRange(next);
                    set({ range: preset });
                }}
                presets={RELATIVE_RANGE_PRESETS}
                preset={state.range || null}
                numberOfMonths={1}
            />
            <output data-testid="state">
                {stamp(range.start)}…{stamp(range.end)}
            </output>
            <output data-testid="search">{location.search}</output>
        </>
    );
}

describe("DateRangePicker with useUrlState", () => {
    it("restores ?range=24h as the active preset and recomputes its dates on load", () => {
        freezeAt(new Date(2026, 11, 21, 9, 45));
        render(
            <MemoryRouter initialEntries={["/logs?range=24h"]}>
                <UrlScreen />
            </MemoryRouter>,
        );
        expect(presetButton("Últimas 24 horas")).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByTestId("state")).toHaveTextContent("2026-12-20 09:45…2026-12-21 09:45");
    });

    it("writes the preset id, not the dates, and drops it when a day is picked", async () => {
        freezeAt(new Date(2026, 11, 21, 9, 45));
        render(
            <MemoryRouter initialEntries={["/logs"]}>
                <UrlScreen />
            </MemoryRouter>,
        );
        fireEvent.click(presetButton("Últimos 7 dias"));
        expect(await screen.findByText("?range=7d")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("gridcell", { name: "10 de dezembro de 2026" }));
        await vi.waitFor(() => expect(screen.getByTestId("search")).toHaveTextContent(/^$/));
        expect(presetButton("Últimos 7 dias")).toHaveAttribute("aria-pressed", "false");
    });

    it("ignores an unknown ?range and opens with nothing selected", () => {
        render(
            <MemoryRouter initialEntries={["/logs?range=abc"]}>
                <UrlScreen />
            </MemoryRouter>,
        );
        expect(screen.getByTestId("state")).toHaveTextContent("-…-");
    });
});

describe("DateRangePicker withTime", () => {
    const startGroup = () => screen.getByRole("group", { name: "Início" });
    const endGroup = () => screen.getByRole("group", { name: "Fim" });

    it("disables the selects while the bound is empty", () => {
        render(<Harness withTime />);
        expect(within(startGroup()).getByRole("combobox", { name: "Início: Hora" })).toBeDisabled();
        expect(within(endGroup()).getByRole("combobox", { name: "Fim: Minuto" })).toBeDisabled();
    });

    it("starts a clicked day at 00:00 and ends the end day at 23:59", () => {
        render(<Harness withTime />);
        fireEvent.click(screen.getByRole("gridcell", { name: "10 de junho de 2026" }));
        fireEvent.click(screen.getByRole("gridcell", { name: "12 de junho de 2026" }));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-10 00:00…2026-06-12 23:59");
    });

    it("keeps the time the start already had when another start day is clicked", () => {
        render(
            <Harness
                withTime
                initial={{ start: new Date(2026, 5, 10, 8, 15), end: new Date(2026, 5, 12, 18) }}
            />,
        );
        fireEvent.click(screen.getByRole("gridcell", { name: "3 de junho de 2026" }));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-03 08:15…-");
    });

    it("reorders with times: an earlier second click ends the old start day at 23:59", () => {
        render(<Harness withTime initial={{ start: new Date(2026, 5, 10, 8, 15), end: null }} />);
        fireEvent.click(screen.getByRole("gridcell", { name: "4 de junho de 2026" }));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-04 08:15…2026-06-10 23:59");
    });

    it("changes the hour and minute of each end and drops the preset", () => {
        const onDetail = vi.fn();
        render(
            <Harness
                withTime
                onDetail={onDetail}
                initial={{ start: new Date(2026, 5, 10, 8, 0), end: new Date(2026, 5, 12, 18, 0) }}
            />,
        );
        fireEvent.change(within(startGroup()).getByRole("combobox", { name: "Início: Hora" }), {
            target: { value: "13" },
        });
        fireEvent.change(within(endGroup()).getByRole("combobox", { name: "Fim: Minuto" }), {
            target: { value: "45" },
        });
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-10 13:00…2026-06-12 18:45");
        expect(onDetail).toHaveBeenLastCalledWith({ preset: null });
    });

    it("swaps the ends when a time puts the start after the end", () => {
        render(
            <Harness
                withTime
                initial={{ start: new Date(2026, 5, 10, 8, 0), end: new Date(2026, 5, 10, 9, 0) }}
            />,
        );
        fireEvent.change(within(startGroup()).getByRole("combobox", { name: "Início: Hora" }), {
            target: { value: "20" },
        });
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-10 09:00…2026-06-10 20:00");
    });

    it("gives the four time selects distinct accessible names, prefixed by start or end", () => {
        render(<Harness withTime initial={{ start: new Date(2026, 5, 10, 13, 5), end: null }} />);
        const names = screen
            .getAllByRole("combobox")
            .map((select) => select.getAttribute("aria-label"));
        expect(names).toEqual(["Início: Hora", "Início: Minuto", "Fim: Hora", "Fim: Minuto"]);
    });

    it("writes the hours in the locale: 24h in pt-BR, AM/PM in en-US", () => {
        const initial = { start: new Date(2026, 5, 10, 13, 5), end: null };
        const { unmount } = render(<Harness withTime initial={initial} />);
        const ptHour = within(startGroup()).getByRole("combobox", { name: "Início: Hora" });
        expect(within(ptHour).getByRole("option", { selected: true })).toHaveTextContent("13");
        unmount();
        render(<Harness withTime locale="en-US" initial={initial} />);
        const enGroup = screen.getByRole("group", { name: "Start" });
        const enHour = within(enGroup).getByRole("combobox", { name: "Start: Hour" });
        expect(within(enHour).getByRole("option", { selected: true }).textContent).toMatch(
            /^1\sPM$/,
        );
        const minute = within(enGroup).getByRole("combobox", { name: "Start: Minute" });
        expect(within(minute).getByRole("option", { selected: true })).toHaveTextContent("05");
    });

    it("keeps the day-only behaviour without withTime: days are midnight, no selects", () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole("gridcell", { name: "10 de junho de 2026" }));
        fireEvent.click(screen.getByRole("gridcell", { name: "12 de junho de 2026" }));
        expect(screen.getByTestId("state")).toHaveTextContent("2026-06-10 00:00…2026-06-12 00:00");
        expect(screen.queryByRole("combobox")).toBeNull();
    });
});
