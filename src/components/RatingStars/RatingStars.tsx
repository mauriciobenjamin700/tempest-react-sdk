/**
 * @tempest-limits props-count — value/defaultValue, max, onChange, size, readonly,
 * disabled, label, name, required, legend and className support both controlled
 * SPA usage and progressive-enhancement native HTML radio forms.
 */
import { useState, type ReactNode } from "react";
import { RATING_STARS_MESSAGES } from "@/i18n/messages/rating-stars";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./RatingStars.module.css";

export type RatingSize = "sm" | "md" | "lg";

export interface RatingStarsProps {
    /** Current selected value (1..max). 0 means none. Optional in native form mode (`name`). */
    value?: number;
    /** Initial value for uncontrolled native radio mode (`name`). */
    defaultValue?: number;
    /** Total number of stars. Default 5. */
    max?: number;
    onChange?: (value: number) => void;
    size?: RatingSize;
    readonly?: boolean;
    disabled?: boolean;
    /** Accessible label for the rating group. Default `tempest.rating.label`. */
    label?: string;
    /**
     * When set, renders native `<input type="radio">` elements inside a
     * `<fieldset>` so the rating submits directly in HTML `<form>` / SSR flows
     * without JavaScript and supports native arrow-key navigation.
     */
    name?: string;
    /** Marks the native radio group as required (native form mode only). */
    required?: boolean;
    /** Optional visible `<legend>` rendered in native form mode. Falls back to a visually hidden `label`. */
    legend?: ReactNode;
    className?: string;
}

/**
 * Star rating control. Renders `max` stars, fills the first `value`. Click a
 * star to set rating (when not readonly). Hovering previews the value.
 *
 * When `name` is provided, renders native `<input type="radio">` inputs inside a
 * `<fieldset>` driven by CSS `:checked` and `:has()` selectors so the DOM stays
 * in natural `1..max` order (ArrowRight always increases the rating) and the
 * selection works even before hydration or without JavaScript.
 */
export function RatingStars({
    value,
    defaultValue,
    max = 5,
    onChange,
    size = "md",
    readonly = false,
    disabled = false,
    label: labelProp,
    name,
    required = false,
    legend,
    className,
}: RatingStarsProps) {
    const text = useTempestText(RATING_STARS_MESSAGES);
    const label = labelProp ?? text.t("tempest.rating.label");
    const [hover, setHover] = useState<number>(0);

    if (name !== undefined && !readonly) {
        const isControlled = value !== undefined;
        return (
            <fieldset
                className={cn(
                    styles.fieldset,
                    styles[size],
                    disabled && styles.disabled,
                    className,
                )}
                disabled={disabled}
            >
                <legend className={legend === undefined ? styles.srOnly : styles.legend}>
                    {legend ?? label}
                </legend>
                <div className={styles.nativeRow}>
                    {Array.from({ length: max }, (_, i) => {
                        const starIndex = i + 1;
                        const starLabel = text.t("tempest.rating.starOf", {
                            label: text.plural("tempest.rating.star", starIndex),
                            count: starIndex,
                            max,
                        });
                        return (
                            <label key={starIndex} className={styles.nativeStar}>
                                <input
                                    type="radio"
                                    name={name}
                                    value={starIndex}
                                    required={required && starIndex === 1}
                                    aria-label={starLabel}
                                    className={styles.radioInput}
                                    checked={isControlled ? value === starIndex : undefined}
                                    defaultChecked={
                                        !isControlled ? defaultValue === starIndex : undefined
                                    }
                                    onChange={() => onChange?.(starIndex)}
                                />
                                <StarIcon filled={false} native />
                            </label>
                        );
                    })}
                </div>
            </fieldset>
        );
    }

    const currentValue = value ?? defaultValue ?? 0;
    const displayed = hover > 0 ? hover : currentValue;

    const handleClick = (next: number): void => {
        if (readonly || disabled) return;
        onChange?.(next);
    };

    return (
        <span
            role="radiogroup"
            aria-label={label}
            className={cn(
                styles.wrapper,
                styles[size],
                disabled && styles.disabled,
                readonly && styles.readonly,
                className,
            )}
            onMouseLeave={() => setHover(0)}
        >
            {Array.from({ length: max }, (_, i) => {
                const starIndex = i + 1;
                const filled = starIndex <= displayed;
                return (
                    <button
                        key={starIndex}
                        type="button"
                        role="radio"
                        aria-checked={currentValue === starIndex}
                        aria-label={text.plural("tempest.rating.star", starIndex)}
                        className={cn(styles.star, filled && styles.filled)}
                        disabled={disabled}
                        onMouseEnter={() => !readonly && !disabled && setHover(starIndex)}
                        onClick={() => handleClick(starIndex)}
                    >
                        <StarIcon filled={filled} />
                    </button>
                );
            })}
        </span>
    );
}

function StarIcon({ filled, native = false }: { filled: boolean; native?: boolean }) {
    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={native ? "var(--tempest-star-fill, none)" : filled ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
    );
}
