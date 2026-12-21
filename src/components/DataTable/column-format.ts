import type { ReactNode } from "react";
import { formatDurationMs } from "@/perf/format";
import { ABSENT_TEXT } from "@/utils/absent";
import { formatPercent } from "@/utils/format";
import { numberFormat } from "@/utils/intl-cache";
import { formatCompactNumber } from "@/utils/numbers";
import type { TableAlign } from "../Table";

/** The built-in numeric formats a {@link DataTableColumn} can name. */
export type DataTableNumericFormat = "duration-ms" | "percent" | "compact" | "number";

/**
 * How a column turns its raw value into the cell's content: one of the built-in
 * numeric formats, or a function of the value and the row.
 */
export type DataTableColumnFormat<T> =
    DataTableNumericFormat | ((value: T[keyof T], row: T) => ReactNode);

/**
 * Read a cell value as a number for a built-in format.
 *
 * A numeric string counts — a backend that serialises decimals as text
 * (`"4321"`) still gets a formatted cell — and anything else is `NaN`, which the
 * formatters print as `"—"`, the same answer as an absent value.
 *
 * @param value - The raw value of the cell.
 * @returns The number, `NaN`, or `null`/`undefined` unchanged.
 */
function toNumber(value: unknown): number | null | undefined {
    if (value === null || value === undefined) return value;
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() !== "") return Number(value);
    return Number.NaN;
}

/**
 * Render a cell with a column's `format`.
 *
 * Display only: the table keeps sorting by the raw value, so a `"duration-ms"`
 * column orders `143 ms` before `4,32 s` because `143 < 4321`, not because of
 * their text.
 *
 * @param format - The column's format.
 * @param value - The raw value of the cell.
 * @param row - The row, for a function format.
 * @param locale - The locale of the numbers (the active `I18nProvider`'s, or pt-BR).
 * @returns The cell content.
 */
export function formatCell<T>(
    format: DataTableColumnFormat<T>,
    value: T[keyof T],
    row: T,
    locale: string,
): ReactNode {
    if (typeof format === "function") return format(value, row);
    const amount = toNumber(value);
    switch (format) {
        case "duration-ms":
            return formatDurationMs(amount, { locale });
        case "percent":
            return formatPercent(amount, { locale });
        case "compact":
            return formatCompactNumber(amount, locale);
        case "number":
            return amount === null || amount === undefined || !Number.isFinite(amount)
                ? ABSENT_TEXT
                : numberFormat(locale).format(amount);
    }
}

/**
 * The alignment a column gets when it sets none: right for a built-in numeric
 * format, so the digits line up, and the Table default otherwise.
 *
 * @param format - The column's format, if any.
 * @returns `"right"` for a numeric format, `undefined` otherwise.
 */
export function defaultAlign<T>(
    format: DataTableColumnFormat<T> | undefined,
): TableAlign | undefined {
    return format === undefined || typeof format === "function" ? undefined : "right";
}
