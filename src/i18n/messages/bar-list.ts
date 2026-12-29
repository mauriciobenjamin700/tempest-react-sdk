import type { MessageTable } from "../use-tempest-text";

/** `BarList` defaults. */
export const BAR_LIST_MESSAGES = {
    "pt-BR": {
        "tempest.barList.noData": "sem dados",
    },
    en: {
        "tempest.barList.noData": "no data",
    },
} as const satisfies MessageTable<string>;
