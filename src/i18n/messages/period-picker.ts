import type { MessageTable } from "../use-tempest-text";

/** `PeriodPicker` defaults. */
export const PERIOD_PICKER_MESSAGES = {
    "pt-BR": {
        "tempest.periodPicker.ariaLabel": "Período do relatório",
        "tempest.periodPicker.yesterday": "Ontem",
        "tempest.periodPicker.last_7_days": "Últimos 7 dias",
        "tempest.periodPicker.current_month": "Mês atual",
        "tempest.periodPicker.last_month": "Mês passado",
        "tempest.periodPicker.custom": "Personalizado",
        "tempest.periodPicker.start": "Data inicial",
        "tempest.periodPicker.end": "Data final",
        "tempest.periodPicker.rangeConnector": "a",
    },
    en: {
        "tempest.periodPicker.ariaLabel": "Report period",
        "tempest.periodPicker.yesterday": "Yesterday",
        "tempest.periodPicker.last_7_days": "Last 7 days",
        "tempest.periodPicker.current_month": "Current month",
        "tempest.periodPicker.last_month": "Last month",
        "tempest.periodPicker.custom": "Custom",
        "tempest.periodPicker.start": "Start date",
        "tempest.periodPicker.end": "End date",
        "tempest.periodPicker.rangeConnector": "to",
    },
} as const satisfies MessageTable<string>;
