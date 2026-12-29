import type { MessageTable } from "../use-tempest-text";

/** `OfflineIndicator` defaults. */
export const OFFLINE_INDICATOR_MESSAGES = {
    "pt-BR": {
        "tempest.offline.offline":
            "Você está offline. As alterações serão sincronizadas ao reconectar.",
        "tempest.offline.online": "Conexão restabelecida.",
    },
    "pt-PT": {
        "tempest.offline.offline":
            "Está offline. As alterações serão sincronizadas ao ligar novamente.",
    },
    en: {
        "tempest.offline.offline": "You're offline. Changes will sync when you reconnect.",
        "tempest.offline.online": "Connection restored.",
    },
} as const satisfies MessageTable<string>;
