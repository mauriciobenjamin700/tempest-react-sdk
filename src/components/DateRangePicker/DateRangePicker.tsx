/**
 * @tempest-limits file-lines, function-lines, props-count — a range is two dates
 * whose validity depends on each other, so the body keeps both ends, the hovered
 * preview end, the active preset and the time of day in one place; splitting the
 * halves would mean each one reaching into the other's state to clamp itself.
 */
import { useCallback, useId, useMemo, useState } from "react";
import type { HTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import { useCalendarNames } from "../Calendar/calendar-names";
import type { DateRangeChangeDetail, DateRangePreset } from "./date-range-presets";
import { PRESET_LABEL_KEYS } from "./date-range-presets";
import { useDateRangeText } from "./date-range-text";
import { DateRangeTime } from "./DateRangeTime";
import styles from "./DateRangePicker.module.css";

export type WeekStart = 0 | 1;

/** A selected range. Either bound may be `null` while picking. */
export interface DateRange {
    start: Date | null;
    end: Date | null;
}

export interface DateRangePickerProps extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "onChange" | "defaultValue"
> {
    /** Controlled selected range. */
    value: DateRange;
    /**
     * Called with the new range as the user picks start then end, a preset or a
     * time. The second argument says which preset produced the range (`null`
     * for days and times): serialize that id, not the dates, to keep a relative
     * range relative (`?range=24h`).
     */
    onChange: (range: DateRange, detail: DateRangeChangeDetail) => void;
    /** How many month grids to show side by side. Default `2`. */
    numberOfMonths?: number;
    /** Initial visible month (uncontrolled). Defaults to the range start or today. */
    defaultMonth?: Date;
    minDate?: Date;
    maxDate?: Date;
    /** First column of the week — `0` Sunday (default) or `1` Monday. */
    weekStartsOn?: WeekStart;
    /**
     * BCP 47 locale of the day and month names (through `Intl`) and of the
     * navigation labels. Default: the active `I18nProvider`'s locale, or
     * `"pt-BR"` with no provider.
     */
    locale?: string;
    /**
     * Shortcut buttons shown above the grid, such as {@link RELATIVE_RANGE_PRESETS}.
     * Each range is computed at the moment of the click.
     */
    presets?: readonly DateRangePreset[];
    /**
     * Id of the preset to show as active (`aria-pressed`). Pass the id restored
     * from the URL; `null` for none. Omitted, the picker remembers the last
     * preset clicked until a day or time is picked.
     */
    preset?: string | null;
    /**
     * Show hour and minute selects for both ends. Hours are written in `locale`
     * (`13` in pt-BR, `1 PM` in en-US); the value stays a `Date`. A clicked start
     * day keeps its time (default 00:00) and a clicked end day ends at
     * 23:59:59.999 unless it already had a time. Default `false`.
     */
    withTime?: boolean;
}

/** Hours, minutes, seconds and milliseconds of a time of day. */
type Clock = readonly [number, number, number, number];

const START_OF_DAY: Clock = [0, 0, 0, 0];
const END_OF_DAY: Clock = [23, 59, 59, 999];

const DAYS_IN_GRID = 42;

/** Week indexes of the 6x7 grid, one ARIA `row` each. */
const WEEKS: readonly number[] = [0, 1, 2, 3, 4, 5];

function makeDate(year: number, month: number, day: number): Date {
    return new Date(year, month, day);
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * The clicked day at the time `from` already had, or at `fallback`.
 *
 * @param day - The clicked day (midnight).
 * @param from - The bound being replaced, whose time is kept.
 * @param fallback - The time when there is none to keep.
 * @returns The day with a time of day.
 */
function atClock(day: Date, from: Date | null, fallback: Clock): Date {
    const [hours, minutes, seconds, ms] = from
        ? [from.getHours(), from.getMinutes(), from.getSeconds(), from.getMilliseconds()]
        : fallback;
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, seconds, ms);
}

/** Whole months from `a` to `b`. */
function monthsBetween(a: Date, b: Date): number {
    return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
}

function addMonths(date: Date, offset: number): Date {
    return makeDate(date.getFullYear(), date.getMonth() + offset, 1);
}

function isSameDay(a: Date, b: Date): boolean {
    return (
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

function isOutOfRange(date: Date, minDate?: Date, maxDate?: Date): boolean {
    const day = startOfDay(date).getTime();
    if (minDate && day < startOfDay(minDate).getTime()) return true;
    if (maxDate && day > startOfDay(maxDate).getTime()) return true;
    return false;
}

/** Inclusive-exclusive-agnostic "strictly between a and b" (a/b order-independent). */
function isBetween(date: Date, a: Date, b: Date): boolean {
    const t = startOfDay(date).getTime();
    const lo = Math.min(startOfDay(a).getTime(), startOfDay(b).getTime());
    const hi = Math.max(startOfDay(a).getTime(), startOfDay(b).getTime());
    return t > lo && t < hi;
}

function buildGrid(month: Date, weekStartsOn: WeekStart): Date[] {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const firstWeekday = makeDate(year, monthIndex, 1).getDay();
    const leading = (firstWeekday - weekStartsOn + 7) % 7;
    const start = makeDate(year, monthIndex, 1 - leading);
    return Array.from({ length: DAYS_IN_GRID }, (_, i) =>
        makeDate(start.getFullYear(), start.getMonth(), start.getDate() + i),
    );
}

/**
 * Date-range picker: pick a start day, then an end day, across one or more
 * month grids. The hovered day previews the range before the end is committed.
 * Pure `Date` math — no date libraries. For a single date, use `Calendar`.
 *
 * Selection: first click sets `start` (clears `end`); the next click sets `end`
 * (auto-ordered if you click earlier than the start); a third click starts over.
 *
 * `presets` adds shortcut buttons whose range is computed when clicked, and
 * `onChange` reports the preset id next to the range, so the app can keep
 * `?range=24h` in the URL and recompute it on the next visit with
 * `resolveDateRangePreset`. The value itself stays a plain {@link DateRange}:
 * every existing consumer reads `value.start`/`value.end` unchanged.
 *
 * Each month is an ARIA `grid` named by its title, with the weekday header and
 * each week as a `row` (`display: contents`, so the CSS grid layout is
 * unchanged): axe's `aria-required-parent` fails a `gridcell` whose parent is
 * the grid itself.
 */
export function DateRangePicker({
    value,
    onChange,
    numberOfMonths = 2,
    defaultMonth,
    minDate,
    maxDate,
    weekStartsOn = 0,
    locale,
    presets,
    preset: presetProp,
    withTime = false,
    className,
    ...props
}: DateRangePickerProps) {
    const [visibleMonth, setVisibleMonth] = useState<Date>(() => {
        const base = defaultMonth ?? value.start ?? new Date();
        return makeDate(base.getFullYear(), base.getMonth(), 1);
    });
    const [hovered, setHovered] = useState<Date | null>(null);

    const today = useMemo(() => startOfDay(new Date()), []);
    const names = useCalendarNames(locale);
    const text = useDateRangeText(locale);
    const [ownPreset, setOwnPreset] = useState<string | null>(null);
    const activePreset = presetProp !== undefined ? presetProp : ownPreset;
    const titleId = useId();
    const weekdayLabels = Array.from(
        { length: 7 },
        (_, i) => names.weekdays[(i + weekStartsOn) % 7],
    );

    const emitCustom = useCallback(
        (range: DateRange): void => {
            setOwnPreset(null);
            onChange(range, { preset: null });
        },
        [onChange],
    );

    const selectDate = useCallback(
        (date: Date): void => {
            if (isOutOfRange(date, minDate, maxDate)) return;
            const { start, end } = value;
            const clock = (day: Date, from: Date | null, fallback: Clock): Date =>
                withTime ? atClock(day, from, fallback) : day;
            if (!start || end) {
                emitCustom({ start: clock(date, start, START_OF_DAY), end: null });
            } else if (startOfDay(date).getTime() < startOfDay(start).getTime()) {
                emitCustom({
                    start: clock(date, start, START_OF_DAY),
                    end: clock(start, null, END_OF_DAY),
                });
            } else {
                emitCustom({ start, end: clock(date, null, END_OF_DAY) });
            }
        },
        [value, emitCustom, minDate, maxDate, withTime],
    );

    const selectPreset = (preset: DateRangePreset): void => {
        const range = preset.range(new Date());
        setOwnPreset(preset.id);
        const months = Math.max(1, numberOfMonths);
        const first =
            monthsBetween(range.start, range.end) < months
                ? range.start
                : addMonths(range.end, 1 - months);
        setVisibleMonth(makeDate(first.getFullYear(), first.getMonth(), 1));
        onChange({ start: range.start, end: range.end }, { preset: preset.id });
    };

    const changeTime = (bound: "start" | "end", date: Date): void => {
        const next = { ...value, [bound]: date };
        if (next.start && next.end && next.start.getTime() > next.end.getTime()) {
            emitCustom({ start: next.end, end: next.start });
        } else {
            emitCustom(next);
        }
    };

    const changeMonth = useCallback((offset: number): void => {
        setVisibleMonth((current) => addMonths(current, offset));
    }, []);

    const previewEnd = value.start && !value.end ? hovered : value.end;

    function dayState(date: Date): {
        selected: boolean;
        inRange: boolean;
        isStart: boolean;
        isEnd: boolean;
    } {
        const { start } = value;
        const end = previewEnd;
        const isStart = start ? isSameDay(date, start) : false;
        const isEnd = end ? isSameDay(date, end) : false;
        const inRange = start && end ? isBetween(date, start, end) : false;
        return { selected: isStart || isEnd, inRange, isStart, isEnd };
    }

    return (
        <div className={cn(styles.root, className)} {...props}>
            {presets && presets.length > 0 && (
                <div
                    className={styles.presets}
                    role="group"
                    aria-label={text.t("tempest.dateRange.presets")}
                >
                    {presets.map((preset) => {
                        const key = Object.hasOwn(PRESET_LABEL_KEYS, preset.id)
                            ? PRESET_LABEL_KEYS[preset.id as keyof typeof PRESET_LABEL_KEYS]
                            : undefined;
                        const active = preset.id === activePreset;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                className={cn(styles.preset, active && styles.presetActive)}
                                aria-pressed={active}
                                onClick={() => selectPreset(preset)}
                            >
                                {preset.label ?? (key ? text.t(key) : preset.id)}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className={styles.header}>
                <button
                    type="button"
                    className={styles.nav}
                    aria-label={names.previous}
                    onClick={() => changeMonth(-1)}
                >
                    {"‹"}
                </button>
                <span className={styles.headerSpacer} aria-hidden />
                <button
                    type="button"
                    className={styles.nav}
                    aria-label={names.next}
                    onClick={() => changeMonth(1)}
                >
                    {"›"}
                </button>
            </div>

            <div className={styles.months} onMouseLeave={() => setHovered(null)}>
                {Array.from({ length: Math.max(1, numberOfMonths) }, (_, monthOffset) => {
                    const month = addMonths(visibleMonth, monthOffset);
                    const cells = buildGrid(month, weekStartsOn);
                    return (
                        <div key={monthOffset} className={styles.month}>
                            <div
                                id={`${titleId}-${monthOffset}`}
                                className={styles.title}
                                aria-live="polite"
                            >
                                {names.monthTitle(month)}
                            </div>
                            <div
                                className={styles.table}
                                role="grid"
                                aria-labelledby={`${titleId}-${monthOffset}`}
                            >
                                <div className={styles.weekdays} role="row">
                                    {weekdayLabels.map((label) => (
                                        <span
                                            key={label}
                                            className={styles.weekday}
                                            role="columnheader"
                                        >
                                            {label}
                                        </span>
                                    ))}
                                </div>
                                <div className={styles.grid} role="rowgroup">
                                    {WEEKS.map((week) => (
                                        <div key={week} className={styles.week} role="row">
                                            {cells
                                                .slice(week * 7, week * 7 + 7)
                                                .map((date, dayOfWeek) => {
                                                    const index = week * 7 + dayOfWeek;
                                                    const inMonth =
                                                        date.getMonth() === month.getMonth();
                                                    const disabled = isOutOfRange(
                                                        date,
                                                        minDate,
                                                        maxDate,
                                                    );
                                                    const { selected, inRange, isStart, isEnd } =
                                                        dayState(date);
                                                    const isToday = isSameDay(date, today);
                                                    return (
                                                        <button
                                                            key={index}
                                                            type="button"
                                                            role="gridcell"
                                                            className={cn(
                                                                styles.day,
                                                                !inMonth && styles.outside,
                                                                inRange && styles.inRange,
                                                                selected && styles.selected,
                                                                isStart && styles.rangeStart,
                                                                isEnd && styles.rangeEnd,
                                                                isToday && styles.today,
                                                            )}
                                                            aria-label={names.dayLabel(date)}
                                                            aria-selected={selected}
                                                            aria-current={
                                                                isToday ? "date" : undefined
                                                            }
                                                            disabled={disabled}
                                                            onClick={() => selectDate(date)}
                                                            onMouseEnter={() => setHovered(date)}
                                                        >
                                                            {date.getDate()}
                                                        </button>
                                                    );
                                                })}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {withTime && (
                <div className={styles.times}>
                    <DateRangeTime
                        label={text.t("tempest.dateRange.start")}
                        date={value.start}
                        text={text}
                        onChange={(date) => changeTime("start", date)}
                    />
                    <DateRangeTime
                        label={text.t("tempest.dateRange.end")}
                        date={value.end}
                        text={text}
                        onChange={(date) => changeTime("end", date)}
                    />
                </div>
            )}
        </div>
    );
}
