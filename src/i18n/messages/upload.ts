import type { MessageTable } from "../use-tempest-text";

/** `Dropzone` and `FileUpload` defaults. */
export const UPLOAD_MESSAGES = {
    "pt-BR": {
        "tempest.upload.prompt": "Arraste arquivos aqui ou clique para selecionar",
        "tempest.upload.remove": "Remover {name}",
    },
    "pt-PT": {
        "tempest.upload.prompt": "Arraste ficheiros aqui ou clique para selecionar",
    },
    en: {
        "tempest.upload.prompt": "Drag files here or click to select",
        "tempest.upload.remove": "Remove {name}",
    },
} as const satisfies MessageTable<string>;
