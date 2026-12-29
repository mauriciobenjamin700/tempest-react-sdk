import type { MessageTable } from "../use-tempest-text";

/** `StorageUsage` defaults. */
export const STORAGE_USAGE_MESSAGES = {
    "pt-BR": {
        "tempest.storage.title": "Armazenamento",
        "tempest.storage.used": "{usage} de {quota} usados",
        "tempest.storage.pending": "{pending} pendentes de envio",
        "tempest.storage.nothingPending": "Nada pendente de envio",
        "tempest.storage.unsupported": "Este navegador não informa o uso de armazenamento.",
        "tempest.storage.overLimit":
            "Armazenamento quase cheio. Sincronize antes de registrar mais dados.",
        "tempest.storage.notPersisted":
            "O armazenamento não é permanente: o navegador pode apagar os dados ainda não enviados.",
        "tempest.storage.persist": "Tornar armazenamento permanente",
    },
    "pt-PT": {
        "tempest.storage.overLimit":
            "Armazenamento quase cheio. Sincronize antes de registar mais dados.",
    },
    en: {
        "tempest.storage.title": "Storage",
        "tempest.storage.used": "{usage} of {quota} used",
        "tempest.storage.pending": "{pending} waiting to upload",
        "tempest.storage.nothingPending": "Nothing waiting to upload",
        "tempest.storage.unsupported": "This browser does not report storage usage.",
        "tempest.storage.overLimit": "Storage is almost full. Sync before recording more data.",
        "tempest.storage.notPersisted":
            "Storage is not persistent: the browser may delete data that was not uploaded yet.",
        "tempest.storage.persist": "Make storage persistent",
    },
} as const satisfies MessageTable<string>;
