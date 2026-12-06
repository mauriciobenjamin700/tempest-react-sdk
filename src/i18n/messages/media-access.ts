import type { MessageTable } from "../use-tempest-text";

/**
 * `useMicrophone`'s classified errors, one sentence per kind (#888).
 *
 * The English table is, word for word, what `classifyMediaError` writes, so an
 * `en` provider shows what the hook always showed. `unknown` has no entry: its
 * message is the browser's own error text, the only place the raw cause lives.
 * One table per device, so a slice with only the camera carries only its five.
 */
export const MICROPHONE_MESSAGES = {
    "pt-BR": {
        "tempest.microphone.unsupported": "Este navegador não dá acesso ao microfone.",
        "tempest.microphone.insecure": "O microfone só funciona em conexão segura (HTTPS).",
        "tempest.microphone.permission-denied":
            "Acesso ao microfone negado. Libere a permissão nas configurações do navegador.",
        "tempest.microphone.not-found": "Nenhum microfone disponível neste aparelho.",
        "tempest.microphone.in-use":
            "O microfone está em uso por outro app. Feche-o e tente de novo.",
    },
    en: {
        "tempest.microphone.unsupported": "Microphone capture is not supported in this browser.",
        "tempest.microphone.insecure": "Microphone access requires a secure (HTTPS) connection.",
        "tempest.microphone.permission-denied":
            "Microphone permission denied. Enable access in your browser settings.",
        "tempest.microphone.not-found": "No microphone available on this device.",
        "tempest.microphone.in-use":
            "The microphone is in use by another app. Close it and try again.",
    },
} as const satisfies MessageTable<string>;

/**
 * `useCameraStream`'s classified errors, one sentence per kind (#888).
 *
 * The English table is, word for word, what `classifyMediaError` writes, so an
 * `en` provider shows what the hook always showed. `unknown` has no entry: its
 * message is the browser's own error text, the only place the raw cause lives.
 * One table per device, so a slice with only the camera carries only its five.
 */
export const CAMERA_MESSAGES = {
    "pt-BR": {
        "tempest.camera.unsupported": "Este navegador não dá acesso à câmera.",
        "tempest.camera.insecure": "A câmera só funciona em conexão segura (HTTPS).",
        "tempest.camera.permission-denied":
            "Acesso à câmera negado. Libere a permissão nas configurações do navegador.",
        "tempest.camera.not-found": "Nenhuma câmera disponível neste aparelho.",
        "tempest.camera.in-use": "A câmera está em uso por outro app. Feche-o e tente de novo.",
    },
    en: {
        "tempest.camera.unsupported": "Camera capture is not supported in this browser.",
        "tempest.camera.insecure": "Camera access requires a secure (HTTPS) connection.",
        "tempest.camera.permission-denied":
            "Camera permission denied. Enable access in your browser settings.",
        "tempest.camera.not-found": "No camera available on this device.",
        "tempest.camera.in-use": "The camera is in use by another app. Close it and try again.",
    },
} as const satisfies MessageTable<string>;

/**
 * `useScreenCapture`'s classified errors, one sentence per kind (#888).
 *
 * The English table is, word for word, what `classifyMediaError` writes, so an
 * `en` provider shows what the hook always showed. `unknown` has no entry: its
 * message is the browser's own error text, the only place the raw cause lives.
 * One table per device, so a slice with only the camera carries only its five.
 */
export const SCREEN_MESSAGES = {
    "pt-BR": {
        "tempest.screen.unsupported": "Este navegador não captura a tela.",
        "tempest.screen.insecure": "A captura de tela só funciona em conexão segura (HTTPS).",
        "tempest.screen.permission-denied":
            "Captura de tela negada. Libere a permissão nas configurações do navegador ou do sistema.",
        "tempest.screen.not-found": "Nenhuma tela disponível para capturar.",
        "tempest.screen.in-use":
            "A captura de tela está em uso por outro app. Feche-o e tente de novo.",
    },
    en: {
        "tempest.screen.unsupported": "Screen capture is not supported in this browser.",
        "tempest.screen.insecure": "Screen access requires a secure (HTTPS) connection.",
        "tempest.screen.permission-denied":
            "Screen permission denied. Enable access in your browser settings.",
        "tempest.screen.not-found": "No screen available on this device.",
        "tempest.screen.in-use": "The screen is in use by another app. Close it and try again.",
    },
} as const satisfies MessageTable<string>;
