import type { MessageTable } from "../use-tempest-text";

/** `MediaGallery` defaults. */
export const MEDIA_GALLERY_MESSAGES = {
    "pt-BR": {
        "tempest.mediaGallery.empty": "Sem imagens disponíveis",
        "tempest.mediaGallery.zoom": "Ampliar imagem",
        "tempest.mediaGallery.select": "Ver imagem {index} de {total}",
        "tempest.mediaGallery.thumbnails": "Miniaturas",
    },
    "pt-PT": {
        "tempest.mediaGallery.empty": "Sem fotografias disponíveis",
        "tempest.mediaGallery.zoom": "Ampliar fotografia",
        "tempest.mediaGallery.select": "Ver fotografia {index} de {total}",
    },
    en: {
        "tempest.mediaGallery.empty": "No images available",
        "tempest.mediaGallery.zoom": "Zoom image",
        "tempest.mediaGallery.select": "View image {index} of {total}",
        "tempest.mediaGallery.thumbnails": "Thumbnails",
    },
} as const satisfies MessageTable<string>;
