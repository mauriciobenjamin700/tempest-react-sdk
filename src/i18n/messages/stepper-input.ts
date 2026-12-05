import type { MessageTable } from "../use-tempest-text";

/** `StepperInput` defaults. */
export const STEPPER_INPUT_MESSAGES = {
    "pt-BR": {
        "tempest.stepper.decrement": "Diminuir",
        "tempest.stepper.increment": "Aumentar",
    },
    en: {
        "tempest.stepper.decrement": "Decrease",
        "tempest.stepper.increment": "Increase",
    },
} as const satisfies MessageTable<string>;
