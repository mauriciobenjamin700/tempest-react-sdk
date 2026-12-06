import type { MessageTable } from "../use-tempest-text";

/** `RefreshIndicator` defaults. */
export const REFRESH_INDICATOR_MESSAGES = {
    "pt-BR": {
        "tempest.refresh.label": "Atualizando",
    },
    en: {
        "tempest.refresh.label": "Refreshing",
    },
} as const satisfies MessageTable<string>;
