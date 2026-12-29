import type { MessageTable } from "../use-tempest-text";

/** `MegaMenu` defaults. */
export const MEGA_MENU_MESSAGES = {
    "pt-BR": {
        "tempest.megaMenu.viewAll": "Ver tudo em {label}",
        "tempest.megaMenu.subitems": "Subcategorias",
    },
    en: {
        "tempest.megaMenu.viewAll": "View all in {label}",
        "tempest.megaMenu.subitems": "Subcategories",
    },
} as const satisfies MessageTable<string>;
