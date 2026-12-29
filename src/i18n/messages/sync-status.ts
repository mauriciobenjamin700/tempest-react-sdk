import type { MessageTable } from "../use-tempest-text";

/** `SyncStatusBadge` defaults, one per status. */
export const SYNC_STATUS_MESSAGES = {
    "pt-BR": {
        "tempest.sync.idle": "Sincronizado",
        "tempest.sync.syncing": "Sincronizando…",
        "tempest.sync.pending": "Pendente",
        "tempest.sync.offline": "Offline",
        "tempest.sync.error": "Erro",
    },
    "pt-PT": {
        "tempest.sync.syncing": "A sincronizar…",
    },
    en: {
        "tempest.sync.idle": "Synced",
        "tempest.sync.syncing": "Syncing…",
        "tempest.sync.pending": "Pending",
        "tempest.sync.offline": "Offline",
        "tempest.sync.error": "Error",
    },
} as const satisfies MessageTable<string>;
