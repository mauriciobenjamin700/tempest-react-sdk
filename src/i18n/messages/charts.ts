import type { MessageTable } from "../use-tempest-text";

/** `tempest-react-sdk/charts` defaults: the loading and empty states. */
export const CHARTS_MESSAGES = {
    "pt-BR": {
        "tempest.charts.loading": "Carregando gráfico",
        "tempest.charts.empty": "Sem dados para exibir",
    },
    "pt-PT": {
        "tempest.charts.loading": "A carregar gráfico",
    },
    en: {
        "tempest.charts.loading": "Loading chart",
        "tempest.charts.empty": "No data to display",
    },
} as const satisfies MessageTable<string>;
