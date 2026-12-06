import type { MessageTable } from "../use-tempest-text";

/** `Kanban` defaults. */
export const KANBAN_MESSAGES = {
    "pt-BR": {
        "tempest.kanban.empty": "Nenhum card",
        "tempest.kanban.card": "Card do quadro — Espaço pega, setas movem, Espaço solta",
        "tempest.kanban.label": "Quadro",
    },
    en: {
        "tempest.kanban.empty": "No cards",
        "tempest.kanban.card": "Board card — Space picks up, arrows move, Space drops",
        "tempest.kanban.label": "Board",
    },
} as const satisfies MessageTable<string>;
