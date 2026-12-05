import type { MessageTable } from "../use-tempest-text";

/** `Combobox` and `MultiSelect` defaults. */
export const PICKER_MESSAGES = {
    "pt-BR": {
        "tempest.picker.placeholder": "Selecione",
        "tempest.picker.empty": "Nenhuma opção encontrada",
        "tempest.picker.remove": "Remover {label}",
    },
    en: {
        "tempest.picker.placeholder": "Select",
        "tempest.picker.empty": "No options found",
        "tempest.picker.remove": "Remove {label}",
    },
} as const satisfies MessageTable<string>;
