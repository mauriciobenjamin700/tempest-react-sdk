import type { MessageTable } from "../use-tempest-text";

/** `ComparisonStat` defaults. */
export const COMPARISON_STAT_MESSAGES = {
    "pt-BR": {
        "tempest.comparisonStat.noData": "sem dados",
        "tempest.comparisonStat.previous": "Anterior:",
        "tempest.comparisonStat.snapshot": "agora",
    },
    en: {
        "tempest.comparisonStat.noData": "no data",
        "tempest.comparisonStat.previous": "Previous:",
        "tempest.comparisonStat.snapshot": "now",
    },
} as const satisfies MessageTable<string>;
