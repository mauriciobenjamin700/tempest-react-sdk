import type { MessageTable } from "../use-tempest-text";

/** `TruncateText` defaults when `expandable` is enabled. */
export const TRUNCATE_TEXT_MESSAGES = {
    "pt-BR": {
        "tempest.truncateText.expand": "Ler mais",
        "tempest.truncateText.collapse": "Mostrar menos",
    },
    en: {
        "tempest.truncateText.expand": "Read more",
        "tempest.truncateText.collapse": "Show less",
    },
} as const satisfies MessageTable<string>;
