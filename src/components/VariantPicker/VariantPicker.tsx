import { VARIANT_PICKER_MESSAGES } from "@/i18n/messages/variant-picker";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import {
    isColorAttribute,
    isReachable,
    type ProductVariant,
    type VariantAttribute,
    type VariantAttributeValue,
    type VariantChoice,
} from "./variant-model";
import styles from "./VariantPicker.module.css";

export interface ColorSwatchProps {
    /** Colour value metadata (label is rendered in full alongside the swatch). */
    value: VariantAttributeValue;
    /** Whether this option is currently selected. */
    selected: boolean;
    /** Whether this option is unreachable given the other chosen dimensions. */
    disabled?: boolean;
    /** Optional accessible label override for unavailable options. */
    unavailableLabel?: string;
    onClick: () => void;
}

/** Colour swatch button keeping the full option label visible next to the dot. */
export function ColorSwatch({
    value,
    selected,
    disabled = false,
    unavailableLabel,
    onClick,
}: ColorSwatchProps) {
    const title = disabled ? unavailableLabel : undefined;
    return (
        <button
            type="button"
            className={cn(styles.swatch, selected && styles.selected)}
            aria-pressed={selected}
            aria-label={disabled && unavailableLabel ? unavailableLabel : undefined}
            title={title}
            disabled={disabled}
            onClick={onClick}
        >
            <span
                className={styles.dot}
                style={{ backgroundColor: value.color_hex ?? undefined }}
                aria-hidden="true"
            />
            <span className={styles.swatchLabel}>{value.label}</span>
        </button>
    );
}

export interface ValuePillProps {
    /** Option metadata. */
    value: VariantAttributeValue;
    /** Whether this option is currently selected. */
    selected: boolean;
    /** Whether this option is unreachable given the other chosen dimensions. */
    disabled?: boolean;
    /** Optional accessible label override for unavailable options. */
    unavailableLabel?: string;
    onClick: () => void;
}

/** Pill button for non-colour variant options (size, material, capacity, etc.). */
export function ValuePill({
    value,
    selected,
    disabled = false,
    unavailableLabel,
    onClick,
}: ValuePillProps) {
    const title = disabled ? unavailableLabel : undefined;
    return (
        <button
            type="button"
            className={cn(styles.pill, selected && styles.selected)}
            aria-pressed={selected}
            aria-label={disabled && unavailableLabel ? unavailableLabel : undefined}
            title={title}
            disabled={disabled}
            onClick={onClick}
        >
            {value.label}
        </button>
    );
}

export interface VariantPickerProps {
    /** Ordered variant dimensions returned by {@link getDimensions}. */
    dimensions: readonly VariantAttribute[];
    /** All variants used to determine which options remain reachable. */
    variants: readonly ProductVariant[];
    /** Current `attributeId -> valueId` map. */
    choice: VariantChoice;
    /** Toggle callback, typically from {@link useVariantChoice}. */
    onToggle: (attributeId: number, valueId: number) => void;
    /** Optional formatter returning the accessible reason for an unavailable option. */
    formatUnavailableLabel?: (label: string) => string;
    className?: string;
}

/**
 * Multi-dimensional variant selector rendering colour swatches (whenever a
 * dimension carries `color_hex`) and pill buttons for every other dimension.
 *
 * Unreachable options stay visible and `disabled` with an accessible reason,
 * never hidden, and each dimension repeats the active value next to its name.
 */
export function VariantPicker({
    dimensions,
    variants,
    choice,
    onToggle,
    formatUnavailableLabel,
    className,
}: VariantPickerProps) {
    const text = useTempestText(VARIANT_PICKER_MESSAGES);
    const unavailableText = (label: string): string =>
        formatUnavailableLabel
            ? formatUnavailableLabel(label)
            : text.t("tempest.variantPicker.unavailable", { label });

    return (
        <div className={cn(styles.root, className)}>
            {dimensions.map((dimension) => {
                const isColor = isColorAttribute(dimension);
                const selectedId = choice[dimension.id];
                const selectedValue = dimension.values.find((entry) => entry.id === selectedId);
                return (
                    <fieldset key={dimension.id} className={styles.group}>
                        <legend className={styles.legend}>
                            <span className={styles.name}>{dimension.name}</span>
                            {selectedValue && (
                                <span className={styles.chosen}>{selectedValue.label}</span>
                            )}
                        </legend>
                        <div className={styles.options}>
                            {dimension.values.map((value) => {
                                const selected = selectedId === value.id;
                                const reachable = isReachable(
                                    variants,
                                    choice,
                                    dimension.id,
                                    value.id,
                                );
                                const disabled = !selected && !reachable;
                                const reason = disabled ? unavailableText(value.label) : undefined;
                                if (isColor) {
                                    return (
                                        <ColorSwatch
                                            key={value.id}
                                            value={value}
                                            selected={selected}
                                            disabled={disabled}
                                            unavailableLabel={reason}
                                            onClick={() => onToggle(dimension.id, value.id)}
                                        />
                                    );
                                }
                                return (
                                    <ValuePill
                                        key={value.id}
                                        value={value}
                                        selected={selected}
                                        disabled={disabled}
                                        unavailableLabel={reason}
                                        onClick={() => onToggle(dimension.id, value.id)}
                                    />
                                );
                            })}
                        </div>
                    </fieldset>
                );
            })}
        </div>
    );
}
