import type { MessageTable } from "../use-tempest-text";

/** Default name of the toast close button. */
export const TOAST_MESSAGES = {
    "pt-BR": {
        "tempest.toast.close": "Fechar notificação",
    },
    en: {
        "tempest.toast.close": "Close notification",
    },
} as const satisfies MessageTable<string>;
