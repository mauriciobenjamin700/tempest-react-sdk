import type { MessageTable } from "../use-tempest-text";

/** `RangeSlider` defaults. */
export const RANGE_SLIDER_MESSAGES = {
    "pt-BR": {
        "tempest.rangeSlider.min": "Mínimo",
        "tempest.rangeSlider.max": "Máximo",
        "tempest.rangeSlider.namedMin": "{name} (mínimo)",
        "tempest.rangeSlider.namedMax": "{name} (máximo)",
    },
    en: {
        "tempest.rangeSlider.min": "Minimum",
        "tempest.rangeSlider.max": "Maximum",
        "tempest.rangeSlider.namedMin": "{name} (minimum)",
        "tempest.rangeSlider.namedMax": "{name} (maximum)",
    },
} as const satisfies MessageTable<string>;
