import type { MessageTable } from "../use-tempest-text";

/** `Table` and `VirtualTable` defaults — also what `DataTable` renders through `Table`. */
export const TABLE_MESSAGES = {
    "pt-BR": {
        "tempest.table.empty": "Nenhum registro encontrado.",
        "tempest.table.scroll": "Tabela rolável horizontalmente",
    },
    "pt-PT": {
        "tempest.table.empty": "Nenhum registo encontrado.",
        "tempest.table.scroll": "Tabela deslocável horizontalmente",
    },
    en: {
        "tempest.table.empty": "No records found.",
        "tempest.table.scroll": "Horizontally scrollable table",
    },
} as const satisfies MessageTable<string>;
