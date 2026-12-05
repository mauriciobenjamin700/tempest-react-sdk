import type { MessageTable } from "../use-tempest-text";

/** `UpdatePrompt` defaults. */
export const UPDATE_PROMPT_MESSAGES = {
    "pt-BR": {
        "tempest.update.message": "Uma nova versão está disponível.",
        "tempest.update.action": "Atualizar",
        "tempest.update.dismiss": "Dispensar",
    },
    en: {
        "tempest.update.message": "A new version is available.",
        "tempest.update.action": "Update",
        "tempest.update.dismiss": "Dismiss",
    },
} as const satisfies MessageTable<string>;
