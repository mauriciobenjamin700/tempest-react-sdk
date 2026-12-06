import type { MessageTable } from "../use-tempest-text";

/** `Sparkline` defaults: the accessible summary of the series. */
export const SPARKLINE_MESSAGES = {
    "pt-BR": {
        "tempest.sparkline.empty": "Sem dados",
        "tempest.sparkline.single": "Valor único: {value}",
        "tempest.sparkline.summary":
            "{count} pontos, {direction}. Início {first}, fim {last}. Mínimo {min}, máximo {max}.",
        "tempest.sparkline.up": "subindo",
        "tempest.sparkline.down": "descendo",
        "tempest.sparkline.flat": "estável",
    },
    en: {
        "tempest.sparkline.empty": "No data",
        "tempest.sparkline.single": "Single value: {value}",
        "tempest.sparkline.summary":
            "{count} points, {direction}. Start {first}, end {last}. Minimum {min}, maximum {max}.",
        "tempest.sparkline.up": "rising",
        "tempest.sparkline.down": "falling",
        "tempest.sparkline.flat": "flat",
    },
} as const satisfies MessageTable<string>;
