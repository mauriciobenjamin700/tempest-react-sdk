import { useCallback, useMemo, useState } from "react";
import {
    findVariant,
    getDimensions,
    type ProductVariant,
    type VariantAttribute,
    type VariantChoice,
} from "./variant-model";

/** Options for {@link useVariantChoice}. */
export interface UseVariantChoiceOptions {
    /** Ordered attribute metadata from the API. */
    attributes: readonly VariantAttribute[];
    /** Available product variants. */
    variants: readonly ProductVariant[];
    /** Optional initial selection (`attributeId -> valueId`). */
    initialChoice?: VariantChoice;
}

/** State and actions returned by {@link useVariantChoice}. */
export interface UseVariantChoiceResult {
    /** Ordered dimensions derived from `attributes` and `variants`. */
    dimensions: VariantAttribute[];
    /** Current `attributeId -> valueId` selection. */
    choice: VariantChoice;
    /** Exact matching variant once every dimension is selected, or `undefined`. */
    selected: ProductVariant | undefined;
    /** Toggle an option, automatically pruning incompatible choices in other dimensions. */
    toggle: (attributeId: number, valueId: number) => void;
    /** Whether every dimension has a selected value. */
    isComplete: boolean;
}

/**
 * Manages multi-dimensional variant selection while keeping incompatible
 * combinations pruned whenever a dimension changes.
 *
 * @param options - Attributes, variants and optional initial selection.
 * @returns Selection state, resolved variant and toggle handler.
 */
export function useVariantChoice({
    attributes,
    variants,
    initialChoice = {},
}: UseVariantChoiceOptions): UseVariantChoiceResult {
    const dimensions = useMemo(() => getDimensions(attributes, variants), [attributes, variants]);
    const dimensionIds = useMemo(() => dimensions.map((dim) => dim.id), [dimensions]);
    const [choice, setChoice] = useState<VariantChoice>(() => ({ ...initialChoice }));

    const toggle = useCallback(
        (attributeId: number, valueId: number) => {
            setChoice((prev) => {
                if (prev[attributeId] === valueId) {
                    const next = { ...prev };
                    delete next[attributeId];
                    return next;
                }

                const next: VariantChoice = { ...prev, [attributeId]: valueId };
                for (const otherId of Object.keys(next).map(Number)) {
                    if (otherId === attributeId) continue;
                    const stillCompatible = variants.some(
                        (variant) =>
                            variant.available !== false &&
                            variant.values.some(
                                (entry) =>
                                    entry.attributeId === attributeId && entry.valueId === valueId,
                            ) &&
                            variant.values.some(
                                (entry) =>
                                    entry.attributeId === otherId &&
                                    entry.valueId === next[otherId],
                            ),
                    );
                    if (!stillCompatible) {
                        delete next[otherId];
                    }
                }
                return next;
            });
        },
        [variants],
    );

    const isComplete =
        dimensionIds.length > 0 && dimensionIds.every((id) => choice[id] !== undefined);
    const selected = useMemo(
        () => (isComplete ? findVariant(variants, choice, dimensionIds) : undefined),
        [isComplete, variants, choice, dimensionIds],
    );

    return { dimensions, choice, selected, toggle, isComplete };
}
