import type { MessageTable } from "../use-tempest-text";

/**
 * `NotFoundPage` defaults. The pt-BR sentences are word for word the ones
 * `tempest-react-native-sdk` prints, so the same app reads the same on both.
 */
export const NOT_FOUND_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.notFound.title": "Página não encontrada",
        "tempest.notFound.description": "O endereço solicitado não existe ou foi movido.",
        "tempest.notFound.home": "Voltar ao início",
        "tempest.notFound.back": "Voltar",
        "tempest.notFound.path": "Endereço",
    },
    en: {
        "tempest.notFound.title": "Page not found",
        "tempest.notFound.description": "The address you asked for doesn't exist or has moved.",
        "tempest.notFound.home": "Back to home",
        "tempest.notFound.back": "Go back",
        "tempest.notFound.path": "Address",
    },
} as const satisfies MessageTable<string>;

/**
 * `ErrorPage` defaults: a generic pair, one for a 5xx and one for a 503, plus
 * the action and details labels.
 */
export const ERROR_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.errorPage.title": "Algo deu errado",
        "tempest.errorPage.description":
            "Ocorreu um erro inesperado. Tente novamente em instantes.",
        "tempest.errorPage.serverTitle": "Erro no servidor",
        "tempest.errorPage.serverDescription":
            "Não foi possível concluir a solicitação agora. Tente novamente.",
        "tempest.errorPage.unavailableTitle": "Serviço indisponível",
        "tempest.errorPage.unavailableDescription":
            "O serviço está temporariamente fora do ar. Tente novamente em instantes.",
        "tempest.errorPage.retry": "Tentar de novo",
        "tempest.errorPage.home": "Voltar ao início",
        "tempest.errorPage.details": "Detalhes técnicos",
        "tempest.errorPage.copy": "Copiar detalhes",
        "tempest.errorPage.copied": "Copiado!",
    },
    en: {
        "tempest.errorPage.title": "Something went wrong",
        "tempest.errorPage.description": "An unexpected error occurred. Please try again shortly.",
        "tempest.errorPage.serverTitle": "Server error",
        "tempest.errorPage.serverDescription":
            "We couldn't complete the request right now. Please try again.",
        "tempest.errorPage.unavailableTitle": "Service unavailable",
        "tempest.errorPage.unavailableDescription":
            "The service is temporarily down. Please try again shortly.",
        "tempest.errorPage.retry": "Try again",
        "tempest.errorPage.home": "Back to home",
        "tempest.errorPage.details": "Technical details",
        "tempest.errorPage.copy": "Copy details",
        "tempest.errorPage.copied": "Copied!",
    },
} as const satisfies MessageTable<string>;

/** `ForceUpdatePage` defaults. `{version}` is filled by the page. */
export const FORCE_UPDATE_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.forceUpdate.title": "Atualização necessária",
        "tempest.forceUpdate.description":
            "Há uma nova versão disponível. Atualize para continuar usando todos os recursos.",
        "tempest.forceUpdate.update": "Atualizar",
        "tempest.forceUpdate.dismiss": "Agora não",
        "tempest.forceUpdate.current": "Atual: {version}",
        "tempest.forceUpdate.minimum": "Mínima: {version}",
    },
    en: {
        "tempest.forceUpdate.title": "Update required",
        "tempest.forceUpdate.description":
            "A new version is available. Update to keep using every feature.",
        "tempest.forceUpdate.update": "Update",
        "tempest.forceUpdate.dismiss": "Not now",
        "tempest.forceUpdate.current": "Current: {version}",
        "tempest.forceUpdate.minimum": "Minimum: {version}",
    },
} as const satisfies MessageTable<string>;

/** `MaintenancePage` defaults. `{date}` is filled with the formatted `until`. */
export const MAINTENANCE_PAGE_MESSAGES = {
    "pt-BR": {
        "tempest.maintenance.title": "Em manutenção",
        "tempest.maintenance.description":
            "Estamos realizando ajustes no serviço. Tente novamente em alguns instantes.",
        "tempest.maintenance.until": "Previsão de retorno: {date}",
        "tempest.maintenance.retry": "Tentar de novo",
        "tempest.maintenance.status": "Ver status do serviço",
    },
    en: {
        "tempest.maintenance.title": "Under maintenance",
        "tempest.maintenance.description":
            "We're making some adjustments to the service. Please try again in a few moments.",
        "tempest.maintenance.until": "Expected back: {date}",
        "tempest.maintenance.retry": "Try again",
        "tempest.maintenance.status": "View service status",
    },
} as const satisfies MessageTable<string>;
