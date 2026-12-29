import type { MessageTable } from "../use-tempest-text";

/** `ChipInput` defaults. */
export const CHIP_INPUT_MESSAGES = {
    "pt-BR": {
        "tempest.chipInput.placeholder": "Adicionar e pressionar Enter…",
        "tempest.chipInput.remove": "Remover {chip}",
    },
    "pt-PT": {
        "tempest.chipInput.placeholder": "Adicionar e premir Enter…",
    },
    en: {
        "tempest.chipInput.placeholder": "Add and press Enter…",
        "tempest.chipInput.remove": "Remove {chip}",
    },
} as const satisfies MessageTable<string>;
