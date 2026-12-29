/** One selectable option inside a variant dimension (e.g. "Azul-escuro", "M"). */
export interface VariantAttributeValue {
    /** Stable value identifier. */
    id: number;
    /** Display label rendered in full (never truncated on colour swatches). */
    label: string;
    /** Optional hex colour code. Presence (never the attribute name) marks a colour dimension. */
    color_hex?: string | null;
}

/** One dimension of a product variant matrix (e.g. colour, size, flavour). */
export interface VariantAttribute {
    /** Stable attribute identifier. */
    id: number;
    /** Dimension display name. */
    name: string;
    /** Available values in API order. */
    values: readonly VariantAttributeValue[];
}

/** One attribute-value assignment stored on a variant. */
export interface VariantAssignment {
    attributeId: number;
    valueId: number;
}

/** Generic variant record independent of router, fetcher or pricing schemas. */
export interface ProductVariant {
    /** Stable variant identifier. */
    id: number;
    /** Whether the variant can be selected. Defaults to `true`. */
    available?: boolean;
    /** Attribute/value pairs describing this variant. */
    values: readonly VariantAssignment[];
}

/** Map of selected `attributeId -> valueId`. */
export type VariantChoice = Record<number, number>;

/**
 * Returns `true` when an attribute represents a colour dimension — detected
 * strictly by the presence of `color_hex` on any value, never by its name.
 *
 * @param attribute - Variant dimension to inspect.
 * @returns Whether swatches should be rendered for this dimension.
 */
export function isColorAttribute(attribute: VariantAttribute): boolean {
    return attribute.values.some(
        (value) => typeof value.color_hex === "string" && value.color_hex.trim().length > 0,
    );
}

/**
 * Builds a canonical order-independent key for a combination of value IDs
 * (`combinationKey([2, 1]) === combinationKey([1, 2])`).
 *
 * @param valueIds - Numeric value identifiers composing a variant.
 * @returns Sorted hyphen-joined key.
 */
export function combinationKey(valueIds: readonly number[]): string {
    return [...valueIds].sort((a, b) => a - b).join("-");
}

/**
 * Computes the Cartesian product of selected values across only the dimensions
 * that have at least one selected value.
 *
 * @param attributes - Ordered variant dimensions.
 * @param selectedIds - IDs of values currently checked by the author.
 * @returns Array of value combinations in dimension order.
 */
export function combineValues(
    attributes: readonly VariantAttribute[],
    selectedIds: readonly number[] | ReadonlySet<number>,
): VariantAttributeValue[][] {
    const selectedSet = selectedIds instanceof Set ? selectedIds : new Set(selectedIds);
    const activeGroups = attributes
        .map((attribute) => attribute.values.filter((value) => selectedSet.has(value.id)))
        .filter((group) => group.length > 0);

    if (activeGroups.length === 0) return [];

    return activeGroups.reduce<VariantAttributeValue[][]>(
        (acc, group) => acc.flatMap((combo) => group.map((value) => [...combo, value])),
        [[]],
    );
}

function variantHas(variant: ProductVariant, attributeId: number, valueId: number): boolean {
    return variant.values.some(
        (entry) => entry.attributeId === attributeId && entry.valueId === valueId,
    );
}

/**
 * Derives ordered dimensions from the attribute definitions, filtering to
 * values referenced by `variants` while preserving API ordering.
 *
 * @param attributes - Ordered attribute definitions from the API.
 * @param variants - Product variants available for selection.
 * @returns Ordered dimensions containing only values present in `variants`.
 */
export function getDimensions(
    attributes: readonly VariantAttribute[],
    variants: readonly ProductVariant[],
): VariantAttribute[] {
    const seen = new Map<number, Set<number>>();
    for (const variant of variants) {
        for (const entry of variant.values) {
            let bucket = seen.get(entry.attributeId);
            if (!bucket) {
                bucket = new Set<number>();
                seen.set(entry.attributeId, bucket);
            }
            bucket.add(entry.valueId);
        }
    }

    return attributes
        .map((attribute): VariantAttribute | null => {
            const ids = seen.get(attribute.id);
            if (!ids) return null;
            const values = attribute.values.filter((value) => ids.has(value.id));
            if (values.length === 0) return null;
            return { ...attribute, values };
        })
        .filter((dimension): dimension is VariantAttribute => dimension !== null);
}

/**
 * Finds the variant matching every selected dimension. Returns `undefined` when
 * the choice is incomplete or no variant matches all chosen values.
 *
 * @param variants - All variants for the item.
 * @param choice - Current `attributeId -> valueId` map.
 * @param requiredAttributeIds - Optional explicit list of dimensions required for completeness.
 * @returns The matching variant, or `undefined`.
 */
export function findVariant(
    variants: readonly ProductVariant[],
    choice: VariantChoice,
    requiredAttributeIds?: readonly number[],
): ProductVariant | undefined {
    const entries = Object.entries(choice).map(([key, valueId]) => [Number(key), valueId] as const);
    if (requiredAttributeIds && requiredAttributeIds.length > 0) {
        if (!requiredAttributeIds.every((id) => choice[id] !== undefined)) return undefined;
    } else if (entries.length === 0) {
        return undefined;
    }

    return variants.find(
        (variant) =>
            variant.values.length === entries.length &&
            entries.every(([attributeId, valueId]) => variantHas(variant, attributeId, valueId)),
    );
}

/**
 * Tests whether selecting `(attributeId, valueId)` can lead to at least one
 * available variant while keeping all *other* currently selected dimensions.
 *
 * Excluding `attributeId` itself lets the user switch directly from one colour
 * to another without deselecting first.
 *
 * @param variants - All variants for the item.
 * @param choice - Current `attributeId -> valueId` map.
 * @param attributeId - Dimension being tested.
 * @param valueId - Candidate option ID.
 * @returns `true` if reachable via an available variant.
 */
export function isReachable(
    variants: readonly ProductVariant[],
    choice: VariantChoice,
    attributeId: number,
    valueId: number,
): boolean {
    const otherEntries = Object.entries(choice)
        .map(([key, id]) => [Number(key), id] as const)
        .filter(([key]) => key !== attributeId);

    return variants.some(
        (variant) =>
            variant.available !== false &&
            variantHas(variant, attributeId, valueId) &&
            otherEntries.every(([otherId, otherValue]) => variantHas(variant, otherId, otherValue)),
    );
}
