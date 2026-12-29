import type { MessageTable } from "../use-tempest-text";

/** `RatingStars` defaults. */
export const RATING_STARS_MESSAGES = {
    "pt-BR": {
        "tempest.rating.label": "Avaliação",
        "tempest.rating.star_one": "{count} estrela",
        "tempest.rating.star_other": "{count} estrelas",
        "tempest.rating.starOf": "{label}, {count} de {max}",
    },
    en: {
        "tempest.rating.label": "Rating",
        "tempest.rating.star_one": "{count} star",
        "tempest.rating.star_other": "{count} stars",
        "tempest.rating.starOf": "{label}, {count} of {max}",
    },
} as const satisfies MessageTable<string>;
