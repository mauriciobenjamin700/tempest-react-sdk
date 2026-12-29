import type { MessageTable } from "../use-tempest-text";

/**
 * The `detail` `uploadPresignedPost` writes into the errors it throws itself (#888).
 *
 * Both languages travel with the throw site, not with `useDescribeApiError`, so
 * an app that never uploads does not carry these sentences.
 */
export const PRESIGNED_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.fileTooLarge": "Arquivo maior que o permitido.",
        "tempest.error.fileTooSmall": "Arquivo menor que o permitido.",
        "tempest.error.fileOverLimit": "Arquivo de {size} bytes excede o limite de {limit} bytes.",
        "tempest.error.signedUrlInvalid": "O link de envio não aceita este arquivo.",
        "tempest.error.signedUrlExpired": "O link de envio expirou.",
    },
    "pt-PT": {
        "tempest.error.fileTooLarge": "Ficheiro maior que o permitido.",
        "tempest.error.fileTooSmall": "Ficheiro menor que o permitido.",
        "tempest.error.fileOverLimit": "Ficheiro de {size} bytes excede o limite de {limit} bytes.",
        "tempest.error.signedUrlInvalid": "O link de envio não aceita este ficheiro.",
    },
    en: {
        "tempest.error.fileTooLarge": "The file is larger than allowed.",
        "tempest.error.fileTooSmall": "The file is smaller than allowed.",
        "tempest.error.fileOverLimit": "The {size}-byte file exceeds the {limit}-byte limit.",
        "tempest.error.signedUrlInvalid": "The upload link does not accept this file.",
        "tempest.error.signedUrlExpired": "The upload link has expired.",
    },
} as const satisfies MessageTable<string>;
