import type { MessageTable } from "../use-tempest-text";

/** `PasswordInput` defaults: the visibility toggle and the five strength levels. */
export const PASSWORD_INPUT_MESSAGES = {
    "pt-BR": {
        "tempest.password.show": "Mostrar senha",
        "tempest.password.hide": "Esconder senha",
        "tempest.password.strength0": "Muito fraca",
        "tempest.password.strength1": "Fraca",
        "tempest.password.strength2": "Razoável",
        "tempest.password.strength3": "Forte",
        "tempest.password.strength4": "Excelente",
    },
    "pt-PT": {
        "tempest.password.show": "Mostrar palavra-passe",
        "tempest.password.hide": "Ocultar palavra-passe",
    },
    en: {
        "tempest.password.show": "Show password",
        "tempest.password.hide": "Hide password",
        "tempest.password.strength0": "Very weak",
        "tempest.password.strength1": "Weak",
        "tempest.password.strength2": "Fair",
        "tempest.password.strength3": "Strong",
        "tempest.password.strength4": "Excellent",
    },
} as const satisfies MessageTable<string>;
