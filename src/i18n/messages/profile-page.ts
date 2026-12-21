import type { MessageTable } from "../use-tempest-text";

/** `ProfilePage` defaults. Same pt-BR copy as the native SDK's `ProfilePage`. */
export const PROFILE_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.profilePage.edit": "Editar perfil",
        "tempest.profilePage.signOut": "Sair",
        "tempest.profilePage.signOutTitle": "Sair da conta?",
        "tempest.profilePage.signOutDescription":
            "Você precisará entrar novamente para acessar sua conta.",
    },
    en: {
        "tempest.profilePage.edit": "Edit profile",
        "tempest.profilePage.signOut": "Sign out",
        "tempest.profilePage.signOutTitle": "Sign out?",
        "tempest.profilePage.signOutDescription":
            "You will need to sign in again to access your account.",
    },
} as const satisfies MessageTable<string>;
