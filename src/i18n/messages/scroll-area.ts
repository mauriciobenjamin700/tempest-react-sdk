import type { MessageTable } from "../use-tempest-text";

/** `ScrollArea` defaults. */
export const SCROLL_AREA_MESSAGES = {
    "pt-BR": {
        "tempest.scrollArea.label": "Área rolável",
    },
    en: {
        "tempest.scrollArea.label": "Scrollable area",
    },
} as const satisfies MessageTable<string>;
