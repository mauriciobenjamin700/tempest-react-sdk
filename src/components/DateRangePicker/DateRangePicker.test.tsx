import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderInEnglish as render } from "../../../test/render-in-english";
import { DateRangePicker, type DateRange } from "./DateRangePicker";

function Harness({ initial }: { initial?: DateRange }) {
    const [range, setRange] = useState<DateRange>(initial ?? { start: null, end: null });
    return (
        <>
            <DateRangePicker
                value={range}
                onChange={setRange}
                numberOfMonths={1}
                defaultMonth={new Date(2026, 5, 1)}
            />
            <output data-testid="state">
                {range.start ? range.start.getDate() : "-"}…{range.end ? range.end.getDate() : "-"}
            </output>
        </>
    );
}

const onChangeSpy = vi.fn();

beforeEach(() => onChangeSpy.mockClear());

const day = (n: number, month = "June") =>
    screen.getByRole("gridcell", { name: `${month} ${n}, 2026` });

describe("DateRangePicker", () => {
    it("picks start then end", () => {
        render(<Harness />);
        fireEvent.click(day(10));
        expect(screen.getByTestId("state")).toHaveTextContent("10…-");
        fireEvent.click(day(20));
        expect(screen.getByTestId("state")).toHaveTextContent("10…20");
    });

    it("auto-orders when the second click is earlier than the first", () => {
        render(<Harness />);
        fireEvent.click(day(20));
        fireEvent.click(day(10));
        expect(screen.getByTestId("state")).toHaveTextContent("10…20");
    });

    it("a third click starts a new range", () => {
        render(<Harness initial={{ start: new Date(2026, 5, 10), end: new Date(2026, 5, 20) }} />);
        fireEvent.click(day(5));
        expect(screen.getByTestId("state")).toHaveTextContent("5…-");
    });

    it("renders multiple months", () => {
        render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={() => {}}
                numberOfMonths={2}
                defaultMonth={new Date(2026, 5, 1)}
            />,
        );
        expect(screen.getByText("June 2026")).toBeInTheDocument();
        expect(screen.getByText("July 2026")).toBeInTheDocument();
    });
});

describe("DateRangePicker — hover preview and range clamps", () => {
    function dayButtons(): HTMLButtonElement[] {
        return Array.from(document.querySelectorAll<HTMLButtonElement>("button[aria-label]"));
    }

    it("previews the range under the cursor while only the start is set", () => {
        render(<Harness />);
        const days = dayButtons();
        fireEvent.click(days[10]);

        fireEvent.mouseEnter(days[15]);
        const previewed = dayButtons().filter((button) => button.className.includes("inRange"));
        expect(previewed.length).toBeGreaterThan(0);

        fireEvent.mouseLeave(days[15]);
        expect(dayButtons().filter((button) => button.className.includes("inRange")).length).toBe(
            0,
        );
    });

    it("refuses a click outside minDate/maxDate", () => {
        const { container } = render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={() => {}}
                minDate={new Date(2999, 0, 1)}
            />,
        );
        const day = container.querySelector("button[aria-label]") as HTMLButtonElement;
        fireEvent.click(day);
        expect(container.querySelectorAll("[class*='selected']").length).toBe(0);
    });
});

describe("DateRangePicker — maxDate boundary", () => {
    it("refuses a day past maxDate", () => {
        render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={onChangeSpy}
                numberOfMonths={1}
                defaultMonth={new Date(2026, 5, 1)}
                maxDate={new Date(2026, 5, 10)}
            />,
        );
        fireEvent.click(day(20));
        expect(onChangeSpy).not.toHaveBeenCalled();
    });

    it("accepts a day inside the range", () => {
        render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={onChangeSpy}
                numberOfMonths={1}
                defaultMonth={new Date(2026, 5, 1)}
                minDate={new Date(2026, 5, 1)}
                maxDate={new Date(2026, 5, 30)}
            />,
        );
        fireEvent.click(day(15));
        expect(onChangeSpy).toHaveBeenCalled();
    });
});

describe("DateRangePicker — walking the months", () => {
    it("steps forward and back through the calendar", () => {
        render(<Harness />);
        expect(screen.getByText(/June 2026/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Next month" }));
        expect(screen.getByText(/July 2026/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
        expect(screen.getByText(/June 2026/)).toBeInTheDocument();
    });
});

describe("DateRangePicker — grid semantics", () => {
    /** axe's `aria-required-parent` fails a `gridcell` whose parent is the grid itself. */
    it("renders each month as a grid named by its title with every day inside a row", () => {
        render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={onChangeSpy}
                numberOfMonths={2}
                defaultMonth={new Date(2026, 5, 1)}
            />,
        );
        const june = screen.getByRole("grid", { name: /June 2026/ });
        const july = screen.getByRole("grid", { name: /July 2026/ });
        for (const grid of [june, july]) {
            const rows = within(grid).getAllByRole("row");
            expect(rows).toHaveLength(7);
            expect(within(rows[0]).getAllByRole("columnheader")).toHaveLength(7);
            for (const cell of within(grid).getAllByRole("gridcell")) {
                expect(cell.parentElement).toHaveAttribute("role", "row");
            }
        }
    });
});
