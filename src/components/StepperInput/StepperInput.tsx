/**
 * @tempest-limits props-count — value/onChange/onStep/name/min/max/step is the numeric
 * and form contract, format renders it, labels names the increment and decrement
 * buttons for screen readers, and size/disabled/label/className are the field.
 */
import { forwardRef } from "react";
import type { ReactNode } from "react";
import { clamp } from "@/utils/numbers";
import { STEPPER_INPUT_MESSAGES } from "@/i18n/messages/stepper-input";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./StepperInput.module.css";

export interface StepperInputProps {
    /** Current value. */
    value: number;
    /** Fires with the new value (already clamped to min/max). */
    onChange?: (value: number) => void;
    /**
     * Batch-safe functional updater called with `(prev) => clamp(prev ± step, min, max)`.
     * Prefer passing `setState` here when rapid clicks may fire inside the same React
     * render batch; wins over `onChange` when both are supplied.
     */
    onStep?: (updater: (prev: number) => number) => void;
    /**
     * Native HTML form field name. When set, the − and + buttons render as
     * `type="submit"` with `name={name}` and `value={nextValue}` (already clamped),
     * so clicks submit directly inside `<form>` or React Router `fetcher.Form` even
     * without JavaScript.
     */
    name?: string;
    /** Lower bound. Default `0`. */
    min?: number;
    /** Upper bound. Default `Number.POSITIVE_INFINITY`. */
    max?: number;
    /** Increment per click. Default `1`. */
    step?: number;
    /** Visual size. Default `"md"`. */
    size?: "sm" | "md" | "lg";
    /** Disable the whole control. */
    disabled?: boolean;
    /** Optional label rendered above. */
    label?: ReactNode;
    /** Optional formatter for the displayed value. */
    format?: (value: number) => string;
    /** Custom button labels for accessibility. */
    labels?: { decrement: string; increment: string };
    className?: string;
}

/**
 * Numeric +/− stepper. Common in checkout quantity selectors and admin
 * forms. Clamps to `[min, max]` and emits already-bounded values.
 *
 * Pass `onStep={setQty}` to avoid losing increments when several clicks land in
 * the same React batch, and/or `name="quantity"` to render native submit buttons
 * for progressive-enhancement forms.
 *
 * @example
 * <StepperInput value={qty} onStep={setQty} min={1} max={10} />
 */
export const StepperInput = forwardRef<HTMLDivElement, StepperInputProps>(function StepperInput(
    {
        value,
        onChange,
        onStep,
        name,
        min = 0,
        max = Number.POSITIVE_INFINITY,
        step = 1,
        size = "md",
        disabled = false,
        label,
        format,
        labels: labelsProp,
        className,
    },
    ref,
) {
    const text = useTempestText(STEPPER_INPUT_MESSAGES);
    const labels = labelsProp ?? {
        decrement: text.t("tempest.stepper.decrement"),
        increment: text.t("tempest.stepper.increment"),
    };
    const nextDecrement = clamp(value - step, min, max);
    const nextIncrement = clamp(value + step, min, max);
    const isSubmitMode = name !== undefined;

    const decrement = (): void => {
        if (disabled) return;
        if (onStep) {
            onStep((prev) => clamp(prev - step, min, max));
            return;
        }
        onChange?.(nextDecrement);
    };
    const increment = (): void => {
        if (disabled) return;
        if (onStep) {
            onStep((prev) => clamp(prev + step, min, max));
            return;
        }
        onChange?.(nextIncrement);
    };

    const display = format ? format(value) : String(value);
    const canDecrement = !disabled && value > min;
    const canIncrement = !disabled && value < max;

    return (
        <div ref={ref} className={cn(styles.wrapper, className)}>
            {label && <label className={styles.label}>{label}</label>}
            <div className={cn(styles.row, styles[size], disabled && styles.disabled)}>
                <button
                    type={isSubmitMode ? "submit" : "button"}
                    name={name}
                    value={isSubmitMode ? String(nextDecrement) : undefined}
                    className={styles.btn}
                    aria-label={labels.decrement}
                    onClick={decrement}
                    disabled={!canDecrement}
                >
                    −
                </button>
                <span className={styles.value} role="status" aria-live="polite">
                    {display}
                </span>
                <button
                    type={isSubmitMode ? "submit" : "button"}
                    name={name}
                    value={isSubmitMode ? String(nextIncrement) : undefined}
                    className={styles.btn}
                    aria-label={labels.increment}
                    onClick={increment}
                    disabled={!canIncrement}
                >
                    +
                </button>
            </div>
        </div>
    );
});
