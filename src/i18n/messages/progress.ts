import type { MessageTable } from "../use-tempest-text";

/** `Progress` defaults. */
export const PROGRESS_MESSAGES = {
    "pt-BR": {
        "tempest.progress.label": "Progresso",
    },
    en: {
        "tempest.progress.label": "Progress",
    },
} as const satisfies MessageTable<string>;
