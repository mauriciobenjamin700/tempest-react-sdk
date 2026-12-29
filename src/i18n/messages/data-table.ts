import type { MessageTable } from "../use-tempest-text";

/** `DataTable` defaults: search, row actions, selection, expandable rows, sorting and inline editing. */
export const DATA_TABLE_MESSAGES = {
    "pt-BR": {
        "tempest.dataTable.search": "Buscar na tabela",
        "tempest.dataTable.actions": "Ações",
        "tempest.dataTable.selectAll": "Selecionar todas as linhas desta página",
        "tempest.dataTable.selectRow": "Selecionar linha {row}",
        "tempest.dataTable.sortBy": "Ordenar por {column}",
        "tempest.dataTable.editCell": "Editar {column}:",
        "tempest.dataTable.editor": "{column}, linha {row}",
        "tempest.dataTable.saved": "{column} salvo",
        "tempest.dataTable.saveFailed": "Não foi possível salvar {column}.",
        "tempest.dataTable.details": "Detalhes",
        "tempest.dataTable.expandRow": "Mostrar detalhes da linha {row}",
    },
    "pt-PT": {
        "tempest.dataTable.search": "Pesquisar na tabela",
        "tempest.dataTable.saved": "{column} guardado",
        "tempest.dataTable.saveFailed": "Não foi possível guardar {column}.",
    },
    en: {
        "tempest.dataTable.search": "Search the table",
        "tempest.dataTable.actions": "Actions",
        "tempest.dataTable.selectAll": "Select every row on this page",
        "tempest.dataTable.selectRow": "Select row {row}",
        "tempest.dataTable.sortBy": "Sort by {column}",
        "tempest.dataTable.editCell": "Edit {column}:",
        "tempest.dataTable.editor": "{column}, row {row}",
        "tempest.dataTable.saved": "{column} saved",
        "tempest.dataTable.saveFailed": "Couldn't save {column}.",
        "tempest.dataTable.details": "Details",
        "tempest.dataTable.expandRow": "Show details for row {row}",
    },
} as const satisfies MessageTable<string>;
