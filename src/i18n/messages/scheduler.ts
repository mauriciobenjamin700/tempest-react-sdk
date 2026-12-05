import type { MessageTable } from "../use-tempest-text";

/** `Scheduler` landmark defaults. */
export const SCHEDULER_MESSAGES = {
    "pt-BR": {
        "tempest.scheduler.grid": "Grade de horários",
        "tempest.scheduler.agenda": "Agenda",
    },
    en: {
        "tempest.scheduler.grid": "Time grid",
        "tempest.scheduler.agenda": "Schedule",
    },
} as const satisfies MessageTable<string>;
