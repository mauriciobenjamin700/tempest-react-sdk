import type { MessageTable } from "../use-tempest-text";

/**
 * The fixed sentences of `describeApiError` / `useDescribeApiError` (#888).
 */
export const API_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.offline":
            "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
        "tempest.error.validation": "Confira os campos destacados e tente de novo.",
    },
    en: {
        "tempest.error.offline": "Can't reach the server. Check your connection and try again.",
        "tempest.error.validation": "Check the highlighted fields and try again.",
    },
} as const satisfies MessageTable<string>;
