/**
 * @tempest-limits props-count — the eight or so props that repeat across every input
 * in the SDK are one contract, not a bag: label, helperText and error are the three
 * states of the same message slot, and dropping any of them pushes the app back to
 * building the label/help/error scaffolding by hand around a bare control. Beyond
 * those, ChipInput adds only commitKeys and normalize, which are what make it a chip
 * input rather than a text field.
 */
import { useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { CHIP_INPUT_MESSAGES } from "@/i18n/messages/chip-input";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./ChipInput.module.css";

export interface ChipInputProps {
    value: string[];
    onChange: (next: string[]) => void;
    label?: string;
    placeholder?: string;
    helperText?: string;
    error?: string;
    /** Id for the inner input. Generated when omitted. */
    id?: string;
    /**
     * Accessible name for the inner input when there is no visible `label`.
     * Without either, screen readers announce an unnamed text field.
     */
    "aria-label"?: string;
    /** Keys that commit the current draft as a chip. Default: Enter, comma, Tab. */
    commitKeys?: string[];
    /** Lowercase + trim each chip + dedupe. Default: true. */
    normalize?: boolean;
    className?: string;
}

/**
 * Multi-value input. Type a value and press Enter (or comma / Tab) to push a
 * chip. Backspace on empty input removes the last chip.
 *
 * Name the field with `label` (associated through `htmlFor`) or, when the label
 * lives elsewhere in the layout, with `aria-label`. The placeholder is not an
 * accessible name — it disappears as soon as the first chip is added.
 */
export function ChipInput({
    value,
    onChange,
    label,
    placeholder: placeholderProp,
    helperText,
    error,
    commitKeys = ["Enter", ",", "Tab"],
    normalize = true,
    className,
    id,
    "aria-label": ariaLabel,
}: ChipInputProps) {
    const text = useTempestText(CHIP_INPUT_MESSAGES);
    const placeholder = placeholderProp ?? text.t("tempest.chipInput.placeholder");
    const [draft, setDraft] = useState<string>("");
    const inputRef = useRef<HTMLInputElement>(null);
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const describedById = error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined;

    function commit(): void {
        const next = normalize ? draft.trim().toLowerCase() : draft.trim();
        if (!next) return;
        if (value.includes(next)) {
            setDraft("");
            return;
        }
        onChange([...value, next]);
        setDraft("");
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (commitKeys.includes(event.key)) {
            event.preventDefault();
            commit();
            return;
        }
        if (event.key === "Backspace" && !draft && value.length > 0) {
            onChange(value.slice(0, -1));
        }
    }

    function remove(index: number): void {
        const next = value.slice();
        next.splice(index, 1);
        onChange(next);
    }

    return (
        <div className={cn(styles.wrapper, error && styles.error, className)}>
            {label && (
                <label htmlFor={inputId} className={styles.label}>
                    {label}
                </label>
            )}
            <div className={styles.field} onClick={() => inputRef.current?.focus()}>
                {value.map((chip, index) => (
                    <span key={`${chip}-${index}`} className={styles.chip}>
                        {chip}
                        <button
                            type="button"
                            className={styles.remove}
                            aria-label={text.t("tempest.chipInput.remove", { chip })}
                            onClick={() => remove(index)}
                        >
                            ×
                        </button>
                    </span>
                ))}
                <input
                    ref={inputRef}
                    id={inputId}
                    className={styles.input}
                    value={draft}
                    placeholder={value.length === 0 ? placeholder : ""}
                    aria-label={label ? undefined : ariaLabel}
                    aria-invalid={!!error}
                    aria-describedby={describedById}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleKeyDown}
                    onBlur={commit}
                />
            </div>
            {error ? (
                <span id={`${inputId}-error`} className={styles.errorText}>
                    {error}
                </span>
            ) : helperText ? (
                <span id={`${inputId}-helper`} className={styles.helper}>
                    {helperText}
                </span>
            ) : null}
        </div>
    );
}
