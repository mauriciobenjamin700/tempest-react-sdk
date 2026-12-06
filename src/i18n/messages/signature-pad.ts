import type { MessageTable } from "../use-tempest-text";

/** `SignaturePad` defaults. */
export const SIGNATURE_PAD_MESSAGES = {
    "pt-BR": {
        "tempest.signaturePad.label": "Assinatura",
        "tempest.signaturePad.clear": "Limpar",
        "tempest.signaturePad.undo": "Desfazer",
    },
    en: {
        "tempest.signaturePad.label": "Signature",
        "tempest.signaturePad.clear": "Clear",
        "tempest.signaturePad.undo": "Undo",
    },
} as const satisfies MessageTable<string>;
