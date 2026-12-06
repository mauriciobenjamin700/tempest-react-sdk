import type { MessageTable } from "../use-tempest-text";

/** `RatingStars` defaults. */
export const RATING_STARS_MESSAGES = {
    "pt-BR": {
        "tempest.rating.label": "Avaliação",
        "tempest.rating.star_one": "{count} estrela",
        "tempest.rating.star_other": "{count} estrelas",
    },
    en: {
        "tempest.rating.label": "Rating",
        "tempest.rating.star_one": "{count} star",
        "tempest.rating.star_other": "{count} stars",
    },
} as const satisfies MessageTable<string>;
