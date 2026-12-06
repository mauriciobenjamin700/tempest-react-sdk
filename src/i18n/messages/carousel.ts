import type { MessageTable } from "../use-tempest-text";

/** `Carousel` defaults. */
export const CAROUSEL_MESSAGES = {
    "pt-BR": {
        "tempest.carousel.previous": "Slide anterior",
        "tempest.carousel.next": "Próximo slide",
        "tempest.carousel.slides": "Slides",
        "tempest.carousel.goTo": "Ir para o slide {index}",
        "tempest.carousel.position": "{index} de {count}",
    },
    en: {
        "tempest.carousel.previous": "Previous slide",
        "tempest.carousel.next": "Next slide",
        "tempest.carousel.slides": "Slides",
        "tempest.carousel.goTo": "Go to slide {index}",
        "tempest.carousel.position": "{index} of {count}",
    },
} as const satisfies MessageTable<string>;
