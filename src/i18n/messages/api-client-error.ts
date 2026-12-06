import type { MessageTable } from "../use-tempest-text";

/**
 * The `detail` `createApiClient` writes into the errors it throws itself (#888).
 *
 * Both languages travel with the throw site, not with `useDescribeApiError`, so
 * an app that never uploads does not carry these sentences.
 */
export const API_CLIENT_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.redirectRefused":
            "Redirect não seguido: a requisição levava os headers fixos do cliente.",
    },
    en: {
        "tempest.error.redirectRefused":
            "Redirect not followed: the request carried the client's fixed headers.",
    },
} as const satisfies MessageTable<string>;
