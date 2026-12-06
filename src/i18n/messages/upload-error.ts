import type { MessageTable } from "../use-tempest-text";

/**
 * The `detail` `uploadWithProgress` writes into the errors it throws itself (#888).
 *
 * Both languages travel with the throw site, not with `useDescribeApiError`, so
 * an app that never uploads does not carry these sentences.
 */
export const UPLOAD_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.uploadRedirectRefused": "Redirect não seguido no upload.",
        "tempest.error.uploadCrossOrigin": "O upload foi redirecionado para outra origem.",
    },
    en: {
        "tempest.error.uploadRedirectRefused": "Redirect not followed during the upload.",
        "tempest.error.uploadCrossOrigin": "The upload was redirected to another origin.",
    },
} as const satisfies MessageTable<string>;
