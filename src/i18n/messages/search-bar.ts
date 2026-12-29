import type { MessageTable } from "../use-tempest-text";

/** `SearchBar` defaults. */
export const SEARCH_BAR_MESSAGES = {
    "pt-BR": {
        "tempest.searchBar.clear": "Limpar busca",
        "tempest.searchBar.placeholder": "Buscar...",
    },
    "pt-PT": {
        "tempest.searchBar.clear": "Limpar pesquisa",
        "tempest.searchBar.placeholder": "Pesquisar...",
    },
    en: {
        "tempest.searchBar.clear": "Clear search",
        "tempest.searchBar.placeholder": "Search...",
    },
} as const satisfies MessageTable<string>;
