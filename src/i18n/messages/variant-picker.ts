import type { MessageTable } from "../use-tempest-text";

/** `VariantPicker` defaults. */
export const VARIANT_PICKER_MESSAGES = {
    "pt-BR": {
        "tempest.variantPicker.unavailable": "{label} (indisponível)",
    },
    en: {
        "tempest.variantPicker.unavailable": "{label} (unavailable)",
    },
} as const satisfies MessageTable<string>;
