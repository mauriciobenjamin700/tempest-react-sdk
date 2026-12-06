import type { MessageTable } from "../use-tempest-text";

/** The entries `withAllOption` and `withEmptyOption` prepend, read by `useOptionLabels`. */
export const SELECT_MESSAGES = {
    "pt-BR": {
        "tempest.select.all": "Todos",
        "tempest.select.empty": "— Não definido —",
    },
    en: {
        "tempest.select.all": "All",
        "tempest.select.empty": "— Not set —",
    },
} as const satisfies MessageTable<string>;
