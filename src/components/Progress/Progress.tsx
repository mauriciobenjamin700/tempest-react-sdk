/**
 * @tempest-limits props-count — value, max, indeterminate, size, tone, label,
 * showValue and className: a progress bar is one element with eight independent
 * presentation choices, and the destructuring counts them all because none has a
 * sensible sub-object.
 */
import { cn } from "@/utils/cn";
import { PROGRESS_MESSAGES } from "@/i18n/messages/progress";
import { useTempestText } from "@/i18n/use-tempest-text";
import styles from "./Progress.module.css";

export type ProgressVariant = "primary" | "success" | "warning" | "danger";

export interface ProgressProps {
    /** Value between 0 and `max` (or 0-100 by default). Ignored when `indeterminate`. */
    value?: number;
    max?: number;
    variant?: ProgressVariant;
    /** Show an animated indeterminate bar. Default: false. */
    indeterminate?: boolean;
    /** Render a numeric label "x% / max" above the bar. Default: false. */
    showLabel?: boolean;
    /** Optional left-aligned descriptor (e.g. "Enviando arquivo…"). */
    label?: string;
    /**
     * Accessible name for the bar. Defaults to `label` when that is set, and to
     * the localized `tempest.progress.label` ("Progresso") otherwise. Pass it
     * when the generic name does not say what is progressing.
     */
    "aria-label"?: string;
    /** Id of an existing element that names the bar (alternative to `aria-label`). */
    "aria-labelledby"?: string;
    className?: string;
}

/**
 * Linear progress bar with determinate / indeterminate modes.
 *
 * The `progressbar` role requires an accessible name: it comes from
 * `aria-labelledby`, then explicit `aria-label`, then the visible `label`,
 * then the localized `tempest.progress.label`. The last step is there because
 * a bare `<Progress value={30} />` used to render an unnamed `progressbar`
 * (axe `aria-progressbar-name`), and the docs telling every consumer to pass
 * a name is surface the component owes instead.
 */
export function Progress({
    value = 0,
    max = 100,
    variant = "primary",
    indeterminate = false,
    showLabel = false,
    label,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    className,
}: ProgressProps) {
    const text = useTempestText(PROGRESS_MESSAGES);
    const pct = indeterminate ? 0 : Math.max(0, Math.min(100, (value / max) * 100));

    return (
        <div className={cn(styles.wrapper, className)}>
            {(showLabel || label) && (
                <div className={styles.label}>
                    {label && <span>{label}</span>}
                    {showLabel && !indeterminate && <span>{Math.round(pct)}%</span>}
                </div>
            )}
            <div
                role="progressbar"
                aria-label={
                    ariaLabelledBy
                        ? undefined
                        : (ariaLabel ?? label ?? text.t("tempest.progress.label"))
                }
                aria-labelledby={ariaLabelledBy}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={indeterminate ? undefined : value}
                className={cn(styles.bar, indeterminate && styles.indeterminate)}
            >
                <div
                    className={cn(styles.fill, variant !== "primary" && styles[variant])}
                    style={{ width: indeterminate ? undefined : `${pct}%` }}
                />
            </div>
        </div>
    );
}
