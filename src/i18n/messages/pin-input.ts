import type { MessageTable } from "../use-tempest-text";

/** `PinInput` defaults. */
export const PIN_INPUT_MESSAGES = {
    "pt-BR": {
        "tempest.pinInput.digit": "Dígito {index}",
    },
    en: {
        "tempest.pinInput.digit": "Digit {index}",
    },
} as const satisfies MessageTable<string>;
