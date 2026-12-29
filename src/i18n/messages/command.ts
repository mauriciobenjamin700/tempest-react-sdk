import type { MessageTable } from "../use-tempest-text";

/** `Command` defaults. */
export const COMMAND_MESSAGES = {
    "pt-BR": {
        "tempest.command.placeholder": "Digite um comando…",
        "tempest.command.empty": "Nenhum resultado",
        "tempest.command.label": "Paleta de comandos",
    },
    "pt-PT": {
        "tempest.command.placeholder": "Escreva um comando…",
    },
    en: {
        "tempest.command.placeholder": "Type a command…",
        "tempest.command.empty": "No results",
        "tempest.command.label": "Command palette",
    },
} as const satisfies MessageTable<string>;
