import type { MessageTable } from "../use-tempest-text";

/** `PostInstallPrompt` defaults. */
export const POST_INSTALL_MESSAGES = {
    "pt-BR": {
        "tempest.postInstall.title": "App instalado",
        "tempest.postInstall.description":
            "Ele já está na tela inicial (ou na lista de apps) do seu dispositivo. Abra por lá para usar em tela cheia.",
        "tempest.postInstall.close": "Fechar esta aba",
        "tempest.postInstall.continue": "Continuar no navegador",
        "tempest.postInstall.closeBlocked":
            "Este navegador não deixa a página fechar a própria aba: feche-a você e abra o app pelo ícone.",
    },
    "pt-PT": {
        "tempest.postInstall.title": "Aplicação instalada",
        "tempest.postInstall.description":
            "Já está no ecrã principal (ou na lista de aplicações) do seu dispositivo. Abra por lá para usar em ecrã inteiro.",
        "tempest.postInstall.close": "Fechar este separador",
        "tempest.postInstall.closeBlocked":
            "Este navegador não deixa a página fechar o próprio separador: feche-o e abra a aplicação pelo ícone.",
    },
    en: {
        "tempest.postInstall.title": "App installed",
        "tempest.postInstall.description":
            "It is already on your device's home screen (or app list). Open it from there to use it full screen.",
        "tempest.postInstall.close": "Close this tab",
        "tempest.postInstall.continue": "Keep using the browser",
        "tempest.postInstall.closeBlocked":
            "This browser does not let the page close its own tab: close it yourself and open the app from its icon.",
    },
} as const satisfies MessageTable<string>;
