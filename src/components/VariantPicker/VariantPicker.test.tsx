import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
    combinationKey,
    combineValues,
    findVariant,
    getDimensions,
    isColorAttribute,
    isReachable,
    useVariantChoice,
    VariantPicker,
    type ProductVariant,
    type VariantAttribute,
} from "./index";

const ATTRIBUTES: VariantAttribute[] = [
    {
        id: 1,
        name: "Tom",
        values: [
            { id: 10, label: "Azul-escuro", color_hex: "#1e3a8a" },
            { id: 11, label: "Azul-claro", color_hex: "#93c5fd" },
        ],
    },
    {
        id: 2,
        name: "Tamanho",
        values: [
            { id: 20, label: "P" },
            { id: 21, label: "M" },
            { id: 22, label: "G" },
        ],
    },
];

const VARIANTS: ProductVariant[] = [
    {
        id: 100,
        available: true,
        values: [
            { attributeId: 1, valueId: 10 },
            { attributeId: 2, valueId: 20 },
        ],
    },
    {
        id: 101,
        available: true,
        values: [
            { attributeId: 1, valueId: 10 },
            { attributeId: 2, valueId: 21 },
        ],
    },
    {
        id: 102,
        available: true,
        values: [
            { attributeId: 1, valueId: 11 },
            { attributeId: 2, valueId: 22 },
        ],
    },
];

describe("variant-model helpers (#996)", () => {
    it("detects colour attributes by color_hex presence, never by name", () => {
        expect(isColorAttribute(ATTRIBUTES[0])).toBe(true);
        expect(isColorAttribute({ id: 9, name: "Cor", values: [{ id: 1, label: "Azul" }] })).toBe(
            false,
        );
    });

    it("produces order-independent combination keys", () => {
        expect(combinationKey([2, 1])).toBe("1-2");
        expect(combinationKey([1, 2])).toBe("1-2");
    });

    it("computes cartesian product ignoring empty dimensions", () => {
        const combos = combineValues(ATTRIBUTES, [10, 11]);
        expect(combos).toEqual([[ATTRIBUTES[0].values[0]], [ATTRIBUTES[0].values[1]]]);
        const full = combineValues(ATTRIBUTES, [10, 20, 21]);
        expect(full).toHaveLength(2);
    });

    it("filters dimensions to referenced values and resolves reachability excluding the same dimension", () => {
        const dims = getDimensions(ATTRIBUTES, VARIANTS);
        expect(dims).toHaveLength(2);
        expect(isReachable(VARIANTS, { 1: 10 }, 1, 11)).toBe(true);
        expect(isReachable(VARIANTS, { 1: 10 }, 2, 22)).toBe(false);
        expect(findVariant(VARIANTS, { 1: 10, 2: 20 })?.id).toBe(100);
        expect(findVariant(VARIANTS, { 1: 10 }, [1, 2])).toBeUndefined();
    });
});

describe("useVariantChoice & VariantPicker (#996)", () => {
    it("prunes incompatible choices when switching dimensions and marks completion", () => {
        const { result } = renderHook(() =>
            useVariantChoice({ attributes: ATTRIBUTES, variants: VARIANTS }),
        );
        act(() => result.current.toggle(1, 10));
        act(() => result.current.toggle(2, 20));
        expect(result.current.isComplete).toBe(true);
        expect(result.current.selected?.id).toBe(100);

        act(() => result.current.toggle(1, 11));
        expect(result.current.choice).toEqual({ 1: 11 });
        expect(result.current.isComplete).toBe(false);

        act(() => result.current.toggle(2, 22));
        expect(result.current.selected?.id).toBe(102);
    });

    it("renders swatches with full labels, disables unreachable options with accessible reason and allows switching directly", async () => {
        const user = userEvent.setup();
        function Demo() {
            const state = useVariantChoice({
                attributes: ATTRIBUTES,
                variants: VARIANTS,
                initialChoice: { 1: 10 },
            });
            return (
                <VariantPicker
                    dimensions={state.dimensions}
                    variants={VARIANTS}
                    choice={state.choice}
                    onToggle={state.toggle}
                />
            );
        }

        render(<Demo />);
        expect(screen.getAllByText("Azul-escuro")).toHaveLength(2);

        const sizeG = screen.getByRole("button", { name: "G (indisponível)" });
        expect(sizeG).toBeDisabled();
        expect(sizeG).toHaveAttribute("title", "G (indisponível)");

        const lightBlue = screen.getByRole("button", { name: "Azul-claro" });
        expect(lightBlue).not.toBeDisabled();
        await user.click(lightBlue);

        expect(screen.getByRole("button", { name: "G" })).not.toBeDisabled();
        expect(screen.getByRole("button", { name: "P (indisponível)" })).toBeDisabled();
    });
});
