import type { MessageTable } from "../use-tempest-text";

/**
 * `useSpeechRecognition` error messages, one per `SpeechErrorKind` (#888).
 *
 * The English table is what the hook has always written with no provider.
 */
export const SPEECH_RECOGNITION_MESSAGES = {
    "pt-BR": {
        "tempest.speechRecognition.unsupported": "Este navegador não tem reconhecimento de fala.",
        "tempest.speechRecognition.not-allowed":
            "Acesso ao microfone negado. Libere a permissão nas configurações do navegador.",
        "tempest.speechRecognition.no-speech": "Nenhuma fala detectada.",
        "tempest.speechRecognition.audio-capture": "Nenhum microfone disponível neste aparelho.",
        "tempest.speechRecognition.network":
            "Não foi possível falar com o serviço de reconhecimento.",
        "tempest.speechRecognition.aborted": "Reconhecimento cancelado.",
        "tempest.speechRecognition.language-not-supported":
            "O serviço de reconhecimento não aceita este idioma.",
        "tempest.speechRecognition.unknown": "Erro inesperado no reconhecimento de fala.",
    },
    en: {
        "tempest.speechRecognition.unsupported":
            "Speech recognition is not supported in this browser.",
        "tempest.speechRecognition.not-allowed":
            "Microphone permission denied. Enable access in your browser settings.",
        "tempest.speechRecognition.no-speech": "No speech was detected.",
        "tempest.speechRecognition.audio-capture": "No microphone available on this device.",
        "tempest.speechRecognition.network": "The recognition service could not be reached.",
        "tempest.speechRecognition.aborted": "Recognition was cancelled.",
        "tempest.speechRecognition.language-not-supported":
            "The recognition service does not support this language.",
        "tempest.speechRecognition.unknown": "Unexpected error during speech recognition.",
    },
} as const satisfies MessageTable<string>;
