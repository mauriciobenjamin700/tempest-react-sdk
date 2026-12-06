import type { MessageTable } from "../use-tempest-text";

/** `AvatarGroup` defaults. */
export const AVATAR_GROUP_MESSAGES = {
    "pt-BR": {
        "tempest.avatarGroup.more": "Mais {count}",
    },
    en: {
        "tempest.avatarGroup.more": "{count} more",
    },
} as const satisfies MessageTable<string>;
