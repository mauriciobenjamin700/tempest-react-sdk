import type { MessageTable } from "../use-tempest-text";

/** `NavigationRail` defaults. */
export const NAVIGATION_RAIL_MESSAGES = {
    "pt-BR": {
        "tempest.navigationRail.label": "Navegação lateral",
    },
    en: {
        "tempest.navigationRail.label": "Side navigation",
    },
} as const satisfies MessageTable<string>;
