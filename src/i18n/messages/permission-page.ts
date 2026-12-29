import type { MessageTable } from "../use-tempest-text";

/**
 * `PermissionPage` (#925) and `PermissionPrompt` (#967) defaults: per-permission title, rationale, denial text
 * and unsupported text, plus the steps to unblock in each browser family.
 *
 * `{permission}` in the steps is the permission's name as the browser's site
 * settings label it ("Câmera", "Localização"), and `{recheck}` the label of the
 * page's re-check button, so the step names the button the person sees.
 */
export const PERMISSION_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.permission.camera.title": "Acesso à câmera",
        "tempest.permission.camera.rationale":
            "Precisamos da câmera para capturar fotos e escanear códigos.",
        "tempest.permission.camera.denied":
            "O acesso à câmera está bloqueado neste navegador. Libere nas configurações do site para continuar.",
        "tempest.permission.camera.unsupported":
            "Este navegador não dá acesso à câmera. Confira se a página está em HTTPS ou use outro navegador.",
        "tempest.permission.camera.name": "Câmera",
        "tempest.permission.microphone.title": "Acesso ao microfone",
        "tempest.permission.microphone.rationale":
            "Precisamos do microfone para gravar áudio e participar de chamadas.",
        "tempest.permission.microphone.denied":
            "O acesso ao microfone está bloqueado neste navegador. Libere nas configurações do site para continuar.",
        "tempest.permission.microphone.unsupported":
            "Este navegador não dá acesso ao microfone. Confira se a página está em HTTPS ou use outro navegador.",
        "tempest.permission.microphone.name": "Microfone",
        "tempest.permission.geolocation.title": "Acesso à localização",
        "tempest.permission.geolocation.rationale":
            "Precisamos da localização para mostrar mapas e informações próximas.",
        "tempest.permission.geolocation.denied":
            "O acesso à localização está bloqueado neste navegador. Libere nas configurações do site para continuar.",
        "tempest.permission.geolocation.unsupported": "Este navegador não informa a localização.",
        "tempest.permission.geolocation.name": "Localização",
        "tempest.permission.notifications.title": "Ativar notificações",
        "tempest.permission.notifications.rationale":
            "Precisamos enviar notificações para avisar sobre atualizações importantes.",
        "tempest.permission.notifications.denied":
            "As notificações estão bloqueadas neste navegador. Libere nas configurações do site para continuar.",
        "tempest.permission.notifications.unsupported":
            "Este navegador não envia notificações. No iPhone e no iPad, adicione o app à tela de início para recebê-las.",
        "tempest.permission.notifications.name": "Notificações",
        "tempest.permission.allow": "Permitir",
        "tempest.permission.notNow": "Agora não",
        "tempest.permission.recheck": "Verificar de novo",
        "tempest.permission.retry": "Tentar de novo",
        "tempest.permission.loading": "Verificando a permissão",
        "tempest.permission.errorTitle": "Não foi possível pedir a permissão",
        "tempest.permission.errorDescription":
            "O navegador não conseguiu acessar este recurso. Confira se ele não está em uso por outro app e tente de novo.",
        "tempest.permission.howTo": "Como liberar",
        "tempest.permission.chromium.1":
            "Toque ou clique no ícone à esquerda do endereço do site (cadeado ou ajustes).",
        "tempest.permission.chromium.2":
            "Abra “Permissões” ou “Configurações do site” e mude {permission} para “Permitir”.",
        "tempest.permission.firefox.1":
            "Clique no ícone de permissões à esquerda do endereço do site.",
        "tempest.permission.firefox.2": "Remova o bloqueio de {permission} no “×” ao lado dele.",
        "tempest.permission.safari.1":
            "No menu Safari, abra “Ajustes para Este Site…” (ou Ajustes › Sites › {permission}).",
        "tempest.permission.safari.2": "Mude {permission} para “Permitir”.",
        "tempest.permission.ios.1":
            "Toque em “aA” na barra de endereço e abra “Ajustes do Site”. Se a opção não aparecer, abra os Ajustes do aparelho › Safari.",
        "tempest.permission.ios.2": "Mude {permission} para “Permitir”.",
        "tempest.permission.other.1": "Abra as configurações do site no menu do navegador.",
        "tempest.permission.other.2": "Mude {permission} para “Permitir”.",
        "tempest.permission.back": "Volte para esta página e toque em “{recheck}”.",
    },
    "pt-PT": {
        "tempest.permission.camera.title": "Acesso à câmara",
        "tempest.permission.camera.rationale":
            "Precisamos da câmara para capturar fotografias e ler códigos.",
        "tempest.permission.camera.denied":
            "O acesso à câmara está bloqueado neste navegador. Ative nas definições do site para continuar.",
        "tempest.permission.camera.unsupported":
            "Este navegador não dá acesso à câmara. Verifique se a página está em HTTPS ou use outro navegador.",
        "tempest.permission.camera.name": "Câmara",
        "tempest.permission.microphone.denied":
            "O acesso ao microfone está bloqueado neste navegador. Ative nas definições do site para continuar.",
        "tempest.permission.geolocation.denied":
            "O acesso à localização está bloqueado neste navegador. Ative nas definições do site para continuar.",
        "tempest.permission.notifications.denied":
            "As notificações estão bloqueadas neste navegador. Ative nas definições do site para continuar.",
        "tempest.permission.notifications.unsupported":
            "Este navegador não envia notificações. No iPhone e no iPad, adicione a aplicação ao ecrã principal para as receber.",
        "tempest.permission.loading": "A verificar a permissão",
        "tempest.permission.chromium.2":
            "Abra “Permissões” ou “Definições do site” e mude {permission} para “Permitir”.",
        "tempest.permission.safari.1":
            "No menu Safari, abra “Definições para Este Site…” (ou Definições › Sites › {permission}).",
        "tempest.permission.ios.1":
            "Toque em “aA” na barra de endereço e abra “Definições do Site”. Se a opção não aparecer, abra as Definições do dispositivo › Safari.",
        "tempest.permission.other.1": "Abra as definições do site no menu do navegador.",
    },
    en: {
        "tempest.permission.camera.title": "Camera access",
        "tempest.permission.camera.rationale": "We need the camera to take photos and scan codes.",
        "tempest.permission.camera.denied":
            "Camera access is blocked in this browser. Allow it in the site settings to continue.",
        "tempest.permission.camera.unsupported":
            "This browser has no camera access. Check that the page is on HTTPS or try another browser.",
        "tempest.permission.camera.name": "Camera",
        "tempest.permission.microphone.title": "Microphone access",
        "tempest.permission.microphone.rationale":
            "We need the microphone to record audio and join calls.",
        "tempest.permission.microphone.denied":
            "Microphone access is blocked in this browser. Allow it in the site settings to continue.",
        "tempest.permission.microphone.unsupported":
            "This browser has no microphone access. Check that the page is on HTTPS or try another browser.",
        "tempest.permission.microphone.name": "Microphone",
        "tempest.permission.geolocation.title": "Location access",
        "tempest.permission.geolocation.rationale":
            "We need your location to show maps and nearby information.",
        "tempest.permission.geolocation.denied":
            "Location access is blocked in this browser. Allow it in the site settings to continue.",
        "tempest.permission.geolocation.unsupported": "This browser does not report location.",
        "tempest.permission.geolocation.name": "Location",
        "tempest.permission.notifications.title": "Turn on notifications",
        "tempest.permission.notifications.rationale":
            "We need to send notifications to tell you about important updates.",
        "tempest.permission.notifications.denied":
            "Notifications are blocked in this browser. Allow them in the site settings to continue.",
        "tempest.permission.notifications.unsupported":
            "This browser does not send notifications. On iPhone and iPad, add the app to the Home Screen to get them.",
        "tempest.permission.notifications.name": "Notifications",
        "tempest.permission.allow": "Allow",
        "tempest.permission.notNow": "Not now",
        "tempest.permission.recheck": "Check again",
        "tempest.permission.retry": "Try again",
        "tempest.permission.loading": "Checking the permission",
        "tempest.permission.errorTitle": "Couldn't ask for the permission",
        "tempest.permission.errorDescription":
            "The browser couldn't reach this device. Check that no other app is using it and try again.",
        "tempest.permission.howTo": "How to allow it",
        "tempest.permission.chromium.1":
            "Tap or click the icon to the left of the site address (lock or tune).",
        "tempest.permission.chromium.2":
            "Open “Permissions” or “Site settings” and set {permission} to “Allow”.",
        "tempest.permission.firefox.1":
            "Click the permissions icon to the left of the site address.",
        "tempest.permission.firefox.2": "Clear the block on {permission} with the “×” next to it.",
        "tempest.permission.safari.1":
            "In the Safari menu, open “Settings for This Website…” (or Settings › Websites › {permission}).",
        "tempest.permission.safari.2": "Set {permission} to “Allow”.",
        "tempest.permission.ios.1":
            "Tap “aA” in the address bar and open “Website Settings”. If it is not there, open the device Settings › Safari.",
        "tempest.permission.ios.2": "Set {permission} to “Allow”.",
        "tempest.permission.other.1": "Open the site settings from the browser menu.",
        "tempest.permission.other.2": "Set {permission} to “Allow”.",
        "tempest.permission.back": "Come back to this page and tap “{recheck}”.",
    },
} as const satisfies MessageTable<string>;
