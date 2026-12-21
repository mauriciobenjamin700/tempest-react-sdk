import type { ChangeEvent } from "react";
import { dateTimeFormat } from "@/utils/intl-cache";
import type { DateRangeText } from "./date-range-text";
import styles from "./DateRangePicker.module.css";

/** Props of {@link DateRangeTime}. */
export interface DateRangeTimeProps {
    /** Visible name of the bound ("Início" / "Start"), also the group's name. */
    label: string;
    /** The bound being edited; `null` disables both selects. */
    date: Date | null;
    /** Resolved sentences and locale. */
    text: DateRangeText;
    /** Called with a copy of `date` at the new hour or minute. */
    onChange: (date: Date) => void;
}

const HOURS: readonly number[] = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES: readonly number[] = Array.from({ length: 60 }, (_, minute) => minute);

/**
 * Hour and minute of one end of a `DateRangePicker` with `withTime`.
 *
 * Internal. Two native `<select>`s rather than `<input type="time">`: the
 * native input formats in the **browser's** language, so an app in pt-BR on an
 * English browser shows "1:00 PM" whatever the picker's `locale` says. Here
 * the hour options are written by `Intl` in the picker's locale ("13" in pt-BR,
 * "1 PM" in en-US) while the value stays a 0–23 hour. The selects keep the
 * native keyboard and the mobile wheel.
 */
export function DateRangeTime({ label, date, text, onChange }: DateRangeTimeProps) {
    const hourFormat = dateTimeFormat(text.locale, { hour: "numeric" });
    const disabled = date === null;

    const change =
        (part: "hour" | "minute") =>
        (event: ChangeEvent<HTMLSelectElement>): void => {
            if (!date) return;
            const next = new Date(date);
            const value = Number(event.target.value);
            if (part === "hour") next.setHours(value);
            else next.setMinutes(value);
            onChange(next);
        };

    return (
        <div className={styles.timeField} role="group" aria-label={label}>
            <span className={styles.timeLabel} aria-hidden>
                {label}
            </span>
            <select
                className={styles.timeSelect}
                aria-label={`${label}: ${text.t("tempest.dateRange.hour")}`}
                value={date ? date.getHours() : ""}
                disabled={disabled}
                onChange={change("hour")}
            >
                {disabled && <option value="">--</option>}
                {HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                        {hourFormat.format(new Date(2025, 0, 5, hour))}
                    </option>
                ))}
            </select>
            <span className={styles.timeSeparator} aria-hidden>
                {":"}
            </span>
            <select
                className={styles.timeSelect}
                aria-label={`${label}: ${text.t("tempest.dateRange.minute")}`}
                value={date ? date.getMinutes() : ""}
                disabled={disabled}
                onChange={change("minute")}
            >
                {disabled && <option value="">--</option>}
                {MINUTES.map((minute) => (
                    <option key={minute} value={minute}>
                        {minute.toString().padStart(2, "0")}
                    </option>
                ))}
            </select>
        </div>
    );
}
