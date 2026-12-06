import type { MessageTable } from "../use-tempest-text";

/** `Lightbox` defaults; its close button reads `tempest.common.close`. */
export const LIGHTBOX_MESSAGES = {
    "pt-BR": {
        "tempest.common.close": "Fechar",
        "tempest.lightbox.previous": "Imagem anterior",
        "tempest.lightbox.next": "Próxima imagem",
    },
    en: {
        "tempest.common.close": "Close",
        "tempest.lightbox.previous": "Previous image",
        "tempest.lightbox.next": "Next image",
    },
} as const satisfies MessageTable<string>;
