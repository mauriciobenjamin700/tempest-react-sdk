import type { MessageTable } from "../use-tempest-text";

/** `Wizard` defaults. */
export const WIZARD_MESSAGES = {
    "pt-BR": {
        "tempest.wizard.next": "Avançar",
        "tempest.wizard.back": "Voltar",
        "tempest.wizard.finish": "Concluir",
        "tempest.wizard.optional": "(opcional)",
    },
    en: {
        "tempest.wizard.next": "Next",
        "tempest.wizard.back": "Back",
        "tempest.wizard.finish": "Finish",
        "tempest.wizard.optional": "(optional)",
    },
} as const satisfies MessageTable<string>;
