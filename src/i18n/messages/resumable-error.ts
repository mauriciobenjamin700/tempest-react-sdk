import type { MessageTable } from "../use-tempest-text";

/**
 * The `detail` `createResumableUpload` writes into the errors it throws itself (#888).
 *
 * Both languages travel with the throw site, not with `useDescribeApiError`, so
 * an app that never uploads does not carry these sentences.
 */
export const RESUMABLE_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.resumableRedirectRefused":
            "Redirect não seguido: a requisição do upload levava os headers fixos.",
        "tempest.error.uploadExpired": "O upload expirou no servidor. Comece de novo.",
        "tempest.error.uploadOffsetMissing": "HEAD sem Upload-Offset.",
        "tempest.error.uploadCreationRefused": "Criação do upload recusada.",
        "tempest.error.uploadLocationMissing": "Criação do upload sem cabeçalho Location.",
        "tempest.error.uploadOffsetConflict":
            "Offset divergente — o servidor já tinha esses bytes.",
        "tempest.error.uploadChunkRefused": "Chunk recusado pelo servidor.",
        "tempest.error.uploadOffsetStalled":
            "O servidor confirmou o chunk sem avançar o Upload-Offset ({from} → {confirmed}).",
    },
    en: {
        "tempest.error.resumableRedirectRefused":
            "Redirect not followed: the upload request carried fixed headers.",
        "tempest.error.uploadExpired": "The upload expired on the server. Start again.",
        "tempest.error.uploadOffsetMissing": "HEAD without Upload-Offset.",
        "tempest.error.uploadCreationRefused": "The server refused to create the upload.",
        "tempest.error.uploadLocationMissing": "Upload created without a Location header.",
        "tempest.error.uploadOffsetConflict":
            "Offset mismatch — the server already had those bytes.",
        "tempest.error.uploadChunkRefused": "The server refused the chunk.",
        "tempest.error.uploadOffsetStalled":
            "The server confirmed the chunk without advancing Upload-Offset ({from} → {confirmed}).",
    },
} as const satisfies MessageTable<string>;
