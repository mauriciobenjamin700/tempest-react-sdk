import type { MessageTable } from "../use-tempest-text";

/** `DateRangePicker` defaults: the built-in preset labels and the time fields. */
export const DATE_RANGE_MESSAGES = {
    "pt-BR": {
        "tempest.dateRange.presets": "Períodos",
        "tempest.dateRange.lastHour": "Última hora",
        "tempest.dateRange.last24Hours": "Últimas 24 horas",
        "tempest.dateRange.last7Days": "Últimos 7 dias",
        "tempest.dateRange.last30Days": "Últimos 30 dias",
        "tempest.dateRange.start": "Início",
        "tempest.dateRange.end": "Fim",
        "tempest.dateRange.hour": "Hora",
        "tempest.dateRange.minute": "Minuto",
    },
    en: {
        "tempest.dateRange.presets": "Ranges",
        "tempest.dateRange.lastHour": "Last hour",
        "tempest.dateRange.last24Hours": "Last 24 hours",
        "tempest.dateRange.last7Days": "Last 7 days",
        "tempest.dateRange.last30Days": "Last 30 days",
        "tempest.dateRange.start": "Start",
        "tempest.dateRange.end": "End",
        "tempest.dateRange.hour": "Hour",
        "tempest.dateRange.minute": "Minute",
    },
} as const satisfies MessageTable<string>;
