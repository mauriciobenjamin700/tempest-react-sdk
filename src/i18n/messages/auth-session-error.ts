import type { MessageTable } from "../use-tempest-text";

/**
 * The `detail` `createTempestAuth` writes into the errors it throws itself
 * (#914): a login or refresh response it refuses to install.
 *
 * Both languages travel with the throw site, like the other `tempest.error.*`
 * tables, so only the auth slice carries them.
 */
export const AUTH_SESSION_ERROR_MESSAGES = {
    "pt-BR": {
        "tempest.error.invalidTokenResponse": "O servidor respondeu sem um token de acesso válido.",
    },
    en: {
        "tempest.error.invalidTokenResponse": "The server answered without a valid access token.",
    },
} as const satisfies MessageTable<string>;
