import type { MessageTable } from "../use-tempest-text";

/** `Calendar` and `DateRangePicker` defaults. Day and month names come from `Intl` in the active locale. */
export const CALENDAR_MESSAGES = {
    "pt-BR": {
        "tempest.calendar.previous": "Mês anterior",
        "tempest.calendar.next": "Próximo mês",
    },
    en: {
        "tempest.calendar.previous": "Previous month",
        "tempest.calendar.next": "Next month",
    },
} as const satisfies MessageTable<string>;
