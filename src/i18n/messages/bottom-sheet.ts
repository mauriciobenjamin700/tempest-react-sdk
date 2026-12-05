import type { MessageTable } from "../use-tempest-text";

/** Default name of the `BottomSheet` drag handle. */
export const BOTTOM_SHEET_MESSAGES = {
    "pt-BR": {
        "tempest.bottomSheet.handle": "Arrastar para fechar",
    },
    en: {
        "tempest.bottomSheet.handle": "Drag to close",
    },
} as const satisfies MessageTable<string>;
