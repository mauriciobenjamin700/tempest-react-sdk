import type { MessageTable } from "../use-tempest-text";

/** `TimePicker` defaults. */
export const TIME_PICKER_MESSAGES = {
    "pt-BR": {
        "tempest.timePicker.hours": "Horas",
        "tempest.timePicker.minutes": "Minutos",
        "tempest.timePicker.period": "Período",
    },
    en: {
        "tempest.timePicker.hours": "Hours",
        "tempest.timePicker.minutes": "Minutes",
        "tempest.timePicker.period": "Period",
    },
} as const satisfies MessageTable<string>;
