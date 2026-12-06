import type { MessageTable } from "../use-tempest-text";

/** `ImageCropper` defaults. `{zoomIn}`, `{zoomOut}` and `{reset}` in the hint are filled with `<kbd>` keys. */
export const IMAGE_CROPPER_MESSAGES = {
    "pt-BR": {
        "tempest.imageCropper.label": "Área de recorte",
        "tempest.imageCropper.zoom": "Zoom",
        "tempest.imageCropper.reset": "Centralizar",
        "tempest.imageCropper.hint":
            "Arraste para reposicionar. Setas movem, {zoomIn} e {zoomOut} dão zoom, {reset} centraliza.",
    },
    en: {
        "tempest.imageCropper.label": "Crop area",
        "tempest.imageCropper.zoom": "Zoom",
        "tempest.imageCropper.reset": "Center",
        "tempest.imageCropper.hint":
            "Drag to reposition. Arrows move, {zoomIn} and {zoomOut} zoom, {reset} centers.",
    },
} as const satisfies MessageTable<string>;
