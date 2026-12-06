import type { MessageTable } from "../use-tempest-text";

/** `useViaCEP` error messages, one per `ViaCEPErrorCode` (#888). */
export const VIACEP_MESSAGES = {
    "pt-BR": {
        "tempest.viaCep.invalid": "CEP inválido.",
        "tempest.viaCep.notFound": "CEP não encontrado.",
        "tempest.viaCep.unavailable": "Serviço de CEP indisponível. Tente novamente.",
    },
    en: {
        "tempest.viaCep.invalid": "Invalid CEP.",
        "tempest.viaCep.notFound": "CEP not found.",
        "tempest.viaCep.unavailable": "The CEP service is unavailable. Try again.",
    },
} as const satisfies MessageTable<string>;
