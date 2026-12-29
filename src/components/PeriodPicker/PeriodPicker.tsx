/**
 * @tempest-limits props-count — preset/start/end/timeZone/presets/invalidField/
 * invalidMessage/idPrefix/onPreset/onCustomChange mirror the API-validated civil-day
 * report filter contract without imposing browser `max` restrictions.
 */
import { useMemo } from "react";
import { Input } from "@/components/Input";
import { SegmentedControl } from "@/components/SegmentedControl";
import { PERIOD_PICKER_MESSAGES } from "@/i18n/messages/period-picker";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import {
    CALENDAR_PERIOD_PRESETS,
    type CalendarPeriodPresetId,
    type CalendarPeriodPresetOption,
} from "./period-math";
import styles from "./PeriodPicker.module.css";

export interface PeriodPickerProps {
    /** Active preset identifier. */
    preset: CalendarPeriodPresetId;
    /** Start civil date (`YYYY-MM-DD`). */
    start: string;
    /** End civil date (`YYYY-MM-DD`). */
    end: string;
    /**
     * Explicit IANA timezone (e.g. `"America/Sao_Paulo"`) exposed on the wrapper
     * as `data-timezone` so report headers stay aligned with API civil days.
     */
    timeZone?: string;
    /** Shortcut options rendered in the segmented bar. Default {@link CALENDAR_PERIOD_PRESETS}. */
    presets?: readonly CalendarPeriodPresetOption[];
    /** Which custom date field carries an API validation error. */
    invalidField?: "start" | "end" | null;
    /** Translated error message shown directly beneath `invalidField`. */
    invalidMessage?: string | null;
    /** Optional prefix for the custom date input IDs (`<idPrefix>-start` / `<idPrefix>-end`). */
    idPrefix?: string;
    /** Called when the user chooses a preset shortcut. */
    onPreset: (preset: CalendarPeriodPresetId) => void;
    /** Called when either custom date input changes. */
    onCustomChange: (next: { start: string; end: string }) => void;
    /** Accessible label for the segmented preset bar. */
    "aria-label"?: string;
    className?: string;
}

/**
 * Compact civil-day report period picker built on `SegmentedControl` and
 * `Input[type="date"]`.
 *
 * Complementary to `DateRangePicker`: instead of a two-month calendar over local
 * `Date` objects, `PeriodPicker` operates strictly on `YYYY-MM-DD` strings and
 * keeps browser `max` unset so official API validation can return per-field
 * errors through `invalidField` and `invalidMessage`.
 */
export function PeriodPicker({
    preset,
    start,
    end,
    timeZone,
    presets = CALENDAR_PERIOD_PRESETS,
    invalidField = null,
    invalidMessage = null,
    idPrefix,
    onPreset,
    onCustomChange,
    "aria-label": ariaLabel,
    className,
}: PeriodPickerProps) {
    const text = useTempestText(PERIOD_PICKER_MESSAGES);

    const options = useMemo(
        () =>
            presets.map((entry) => ({
                value: entry.id,
                label: entry.label ?? text.t(`tempest.periodPicker.${entry.id}`),
            })),
        [presets, text],
    );

    const startId = idPrefix ? `${idPrefix}-start` : undefined;
    const endId = idPrefix ? `${idPrefix}-end` : undefined;
    const startError = invalidField === "start" ? (invalidMessage ?? undefined) : undefined;
    const endError = invalidField === "end" ? (invalidMessage ?? undefined) : undefined;

    return (
        <div className={cn(styles.root, className)} data-timezone={timeZone}>
            <div className={styles.bar}>
                <SegmentedControl
                    options={options}
                    value={preset}
                    onChange={onPreset}
                    aria-label={ariaLabel ?? text.t("tempest.periodPicker.ariaLabel")}
                />
            </div>
            {preset === "custom" && (
                <div className={styles.customFields}>
                    <Input
                        id={startId}
                        type="date"
                        label={text.t("tempest.periodPicker.start")}
                        value={start}
                        error={startError}
                        onChange={(event) => onCustomChange({ start: event.target.value, end })}
                    />
                    <Input
                        id={endId}
                        type="date"
                        label={text.t("tempest.periodPicker.end")}
                        value={end}
                        error={endError}
                        onChange={(event) => onCustomChange({ start, end: event.target.value })}
                    />
                </div>
            )}
        </div>
    );
}
